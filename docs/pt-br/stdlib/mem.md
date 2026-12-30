---
sidebar_position: 4
title: mem
description: "Referências Geracionais Baseadas em Capacidades — Heap, Shared, alocador, operações brutas."
status: partial
status_detail: "O layout CBGR ThinRef/FatRef, máscaras de capacidade, arenas geracionais, hazard pointers, recuperação por épocas e classes de tamanho do alocador possuem cobertura parcial no interpretador e em código nativo em core-tests/mem/*."
locale: "pt-br"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/pt-br/docs/stdlib/mem"
---

# `core.mem` — Gerenciamento de memória {#core-mem-memory-management}

`core.mem` é a camada de gerenciamento de memória do **Anel 1 (`platform`)** que implementa o CBGR (Referências Geracionais Baseadas em Capacidades), a representação de referências em três níveis (`ThinRef`, `FatRef`), atenuação de capacidades, recuperação por épocas e ponteiros de perigo (hazard pointers), arenas lineares (bump) geracionais e a pilha de alocadores no estilo Mimalloc (`Segment`, 73 classes de tamanho, `LocalHeap` local à thread).

- **Caminho de montagem:** `mount core.mem.{...};` (para reexportações da raiz) ou submódulos explícitos como `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` e `core.mem.arena`.
- **Quando usar `core.mem` vs `core.base`:** Código de aplicação normalmente aloca por meio de `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` e referências tipadas de [`core.base`](/pt-br/docs/stdlib/base) (em `core.prelude`). Recorra a `core.mem` ao escrever alocadores personalizados, arenas com escopo, leitores livres de bloqueios protegidos por hazard pointers, lógica de atenuação de capacidades ou diagnósticos em tempo de execução.

## Escolhendo uma estratégia de alocação {#choosing-an-allocation-strategy}

| Necessidade | Tipo / Módulo | Escopo e sobrecarga |
|---|---|---|
| Valor único possuído na heap | `Heap<T>` (`core.base` / prelúdio) | Dono único, drop determinístico, rastreado por CBGR |
| Posse compartilhada entre tarefas | `Shared<T>` / `Weak<T>` (`core.base` / prelúdio) | Contagem de referências atômica + referências fracas para quebrar ciclos |
| Alocações em lote por requisição/quadro liberadas juntas | `GenerationalArena` (`core.mem.arena`) | Alocação linear rápida + `reset()` de toda a arena |
| Leituras concorrentes livres de bloqueios com liberação adiada | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Recuperação segura livre de bloqueios sem travas globais |
| Atenuação de direitos de leitura/escrita/delegação em ponteiros brutos | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Verificações explícitas de máscara de bits de capacidade |
| Alocação personalizada por slab / classe de tamanho | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 classes de tamanho no estilo Mimalloc para internos do runtime |

## Início rápido {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Status do módulo {#module-status}

Cada módulo-fonte de `core.mem` traz uma declaração `@arch_module(..., lifecycle: Lifecycle.Definition)`
no código-fonte junto com sua cobertura de conformidade em `core-tests/mem/`.
A tabela abaixo registra o ciclo de vida declarado de cada submódulo e a cobertura atual de
conformidade em tempo de execução entre o Nível 0 (`--interp`) e o Nível 1 (`--aot`).

| Eixo | Símbolos | Significado |
|---|---|---|
| **Nível** | `--interp` ✓ / `--aot` ✓ | Ambos os níveis exercitam a superfície pública do módulo; `--interp` é obrigatório, `--aot` acompanha a paridade nativa. |
| **Cobertura de testes** | full / partial / none | "Full" requer suítes unitárias, de propriedades, de integração e de regressão em `core-tests/<x>/<y>/`. |

### Status por módulo de `core.mem` {#core-mem-per-module-status}

A tabela reflete o ciclo de vida `@arch_module` declarado em cada arquivo-fonte
mais o estado da cobertura de testes em `core-tests/mem/`.

| Arquivo | Ciclo de vida | Nível | Testes | Notas |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — bits de capacidade, máscaras e leis de atenuação |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — layout de 32 bytes de `AllocationHeader` e acessores de geração/época |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — consulta de classe de tamanho, alinhamento e dimensionamento de cabeçalho de página |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — viagens de ida e volta de campos do construtor, `.message()` e `.eq()` são cobertos no interpretador |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — layout de 32 bytes de referência gorda e acessores de metadados |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — `hazard_stats()`, `force_reclaim_all()` e `cleanup_thread_hazards()` em execução passam no interpretador |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — a superfície de leitura e escrita é coberta; o avanço de época compartilha a mesma célula escalar e operações atômicas que `current_epoch` e o auxiliar de reinicialização |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — formatos estáticos e viagens de ida e volta de `cbgr_alloc` em tempo real via `Heap<T>` / `Shared<T>`; `realloc` entre fronteiras, alocador de contexto e varreduras completas em AOT permanecem parciais |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — constantes, construtores de `ArenaConfig` (`default`, `fixed`, `custom`), cargas úteis das variantes de `ArenaError` e ciclo de vida real de crescimento por blocos, snapshot/restauração e reinicialização |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — blocos de 32 MiB no estilo Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — caminho rápido local à thread, `Heap.new` real, variantes de `HeapError`, campos de `HeapStats`, conversão `From<SegmentError>` e chaves de codificação de ponteiros com entropia do SO (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — superfície de observação somente leitura |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — eventos de transição de capacidade |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — anel SPMC livre de bloqueios |
| `mem_raw.vr` (em `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` e primitivas brutas de carga/armazenamento — veja `core-tests/intrinsics/` |
| `mod.vr` (raiz do módulo) | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — tipos da raiz do módulo (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), acessores de nível de execução e reexportações guarda-chuva (incluindo `init_encoding_keys` e `encoding_keys_are_seeded`) via `mount core.mem.{Name}` |

Os módulos são promovidos a `--interp` ✓ · `--aot` ✓ assim que as suítes unitárias, de propriedades, de integração
e de regressão passam em ambos os níveis.

### Fronteiras de cobertura {#coverage-boundaries}

Um controle focado de iterador tem resultados correspondentes entre o interpretador e o modo nativo:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Isso não estabelece todo caminho de adaptador de iterador ou construtor. Os
níveis de referência e as superfícies de `Heap<T>`, arena e época possuem suítes de conformidade
no interpretador; a cobertura nativa deve ser estabelecida para a API específica
utilizada. Consulte a suíte de conformidade de cada módulo em `core-tests/mem/`
para saber seu escopo exato.

## Superfície de API arquivo por arquivo {#file-by-file-api-surface}

| Arquivo | O que contém |
|---|---|
| `allocator.vr` | Protocolo `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (metadados CBGR de 32 bytes), alias `MemValidationError` / `ValidationError`, bits `FLAG_*` |
| `thin_ref.vr` | `ThinRef<T>` (16 bytes), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 bytes) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — rastreamento de épocas e callbacks de invalidação |
| `capability.vr` | `MemCapability` + bits `CAP_*`, auxiliares de contenção/atenuação/delegação/revogação/validação, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — arena linear (bump) por bytes com crescimento por blocos fixados e invalidação de geração em O(1) |
| `segment.vr` | `Segment` — regiões virtuais de 32 MiB, no estilo mimalloc |
| `size_class.vr` | Tabela de 73 classes de tamanho (estilo Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — alocação local à thread; chaves de codificação de ponteiros de freelist `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | Superfície de observação somente leitura `MemHeaderView`; `live_allocations` |
| `cap_audit.vr` | Tipo de evento de transição de capacidade `CapEvent` |
| `cap_audit_ring.vr` | Buffer em anel SPMC livre de bloqueios para `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (em `core.intrinsics.runtime`, não em `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — todas recebem endereços |

---

## Referências — três níveis {#references-three-tiers}

### `ThinRef<T>` — 16 bytes {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: flags de capacidade; bits 16-31: época
};
```

Usado para `&T` quando `T: Sized`. Os campos `generation` e `epoch_and_caps` são
fixados na criação da referência; a verificação CBGR os compara com o
`AllocationHeader` da alocação durante a validação. A validação nativa verifica
o pertencimento a uma alocação ativa sob o bloqueio de bucket do registro de alocações
antes de ler a geração diferente de zero, a época e a interseção das capacidades
do snapshot com as atuais — evitando falhas mesmo depois que o alocador
libera uma página do SO. A desreferenciação verificada por meio de
`ThinRef<T>.try_deref(&self)` ou `deref_thin` retorna um
`ThinRefGuard<T>` `affine` com escopo que mantém seu slot de perigo publicado ao longo de todas as leituras
até ser descartado.

A referência empacota **capacidades nos bits baixos, época nos bits altos**: `pack_epoch_caps`
(`capability.vr`) é `((epoch as UInt32) << 16) | (caps as UInt32)`. Leia-os
com `unpack_epoch` / `unpack_caps`, ou com os acessores `.epoch()` /
`.capabilities()` na referência, em vez de fazer deslocamentos de bits manualmente.

### `FatRef<T>` — 32 bytes {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // apagado para Byte; o tipo do elemento permanece em `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: capacidades; bits 16-31: época
    metadata: Int,            // comprimento da fatia, ponteiro de vtable de protocolo dinâmico etc.
    offset_from_base: UInt32, // diferente de zero para referências interiores
    reserved: UInt32,         // formato de armazenamento da fatia
};
```

Um snapshot de fatia armazena a contagem de elementos e o deslocamento em bytes a partir da alocação original. Seu formato de armazenamento registra a distância entre os elementos na memória. Zero denota slots de valor de oito bytes; 1, 2, 4 e 8 denotam inteiros empacotados; e `0x84` e `0x88` denotam números de ponto flutuante empacotados. Os metadados de um objeto de protocolo contêm seu ponteiro de vtable. As operações de fatia aceitam `FatRef<[T]>`.

Para uma alocação CBGR ativa, o construtor inseguro `fat_ref_from_heap` lê a geração, a época e os direitos atuais do cabeçalho de alocação. Forneça a contagem de elementos inicializados, os direitos solicitados e o formato de armazenamento real. `slice_view` e `split_at` preservam essa identidade e calculam deslocamentos em bytes, inclusive para fatias aninhadas.

Passe a memória de suporte original tipada ao acessar um elemento. `read_element` copia um valor cujo tipo implementa `Copy`. Os dois visitantes recebem uma fatia de elemento único, compartilhada para `with_element` e exclusiva para `with_element_mut`. Neste exemplo, a escrita atinge o índice 3 da memória de suporte original.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

A revogação também toma emprestada a memória de suporte original. Com o direito de revogação, `snapshot.revoke(backing)` invalida toda cópia e subfatia daquela geração. Uma revogação repetida retorna um erro.

O portador físico tem o layout mostrado acima. Uma consulta de bytecode como `FatRef<[Int]>.size` precisa de evidência de layout de destino para esta representação em C. Uma imagem sem essa evidência relata `unresolved declared type layout`.

### `AllocationHeader` — 32 bytes, alinhado à linha de cache {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // deslocamento  0 — bytes de carga útil, cabeçalho excluído
    alignment:      UInt16,   // deslocamento  4 — alinhamento solicitado (validado <= 4096)
    base_offset:    UInt16,   // deslocamento  6 — endereço do cabeçalho - base do malloc
    generation:     UInt32,   // deslocamento  8 — atômico; incrementado ao liberar (QUENTE)
    epoch_and_caps: UInt32,   // deslocamento 12 — atômico; época nos bits baixos, capacidades nos altos
    type_id:        UInt32,   // deslocamento 16
    flags:          UInt32,   // deslocamento 20
    ref_count:      UInt32,   // deslocamento 24 — atômico; uma alocação começa em 1
    total:          UInt32,   // deslocamento 28 — folga frontal + cabeçalho + carga útil
};
```

Exatamente 32 bytes, alinhado a 32 bytes, e a ordem dos campos É a ordem dos bytes —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) e `_CAPABILITIES_OFFSET` (14) indexam
diretamente em `epoch_and_caps` do cabeçalho em um destino little-endian.
Essa representação do cabeçalho de alocação difere do snapshot da referência.
Leia os campos do cabeçalho por meio de `load_epoch()` e `load_capabilities()`; os
auxiliares de empacotamento/desempacotamento de referência aplicam-se apenas aos snapshots `ThinRef` e `FatRef`.

Prefixado a toda alocação rastreada pelo CBGR. O cabeçalho reside na
mesma linha de cache que o objeto (ou adjacente a ele), portanto a verificação CBGR é
tipicamente um acerto quente em L1.

### Validação de referências {#reference-validation}

O acesso seguro requer que os metadados da alocação permaneçam ativos durante toda a validação
e o acesso subsequente à memória. Para uma alocação ativa, a verificação compara
a geração diferente de zero e a época da referência com o cabeçalho de alocação, e então
faz a interseção das capacidades da referência com as capacidades atuais do proprietário.
A leitura requer `Read`; a mutação também requer `Write`. Uma capacidade revogada
não pode ser recuperada criando uma referência de campo a partir de um snapshot mais antigo.

No Nível 1 AOT nativo, a validação CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) e a
revogação (`verum_cbgr_invalidate`) verificam o pertencimento a uma alocação ativa sob
o bloqueio de bucket do registro de alocações antes de ler os campos de geração, época ou
capacidade. Verificar o pertencimento sob o bloqueio evita falhas em
alocações não mapeadas ou liberadas (incluindo páginas grandes desmapeadas pelo SO) e
elimina condições de corrida TOCTOU de aposentadoria concorrente sem mascaramento de sinais nem
leituras de cabeçalho não verificadas após a validação. O interpretador da mesma forma verifica seu
registro de alocações antes de ler cabeçalhos de alocação em ponte.

O design do runtime tem como meta uma verificação CBGR abaixo de 15 ns. Isso é um orçamento de
desempenho, não uma garantia para todo backend nem uma prova de segurança de memória.

---

## `Heap<T>` — alocação única com posse exclusiva {#heap-unique-owned-allocation}

`Heap<T>` e `Shared<T>` são declarados em `core.base.memory`, não em
`core.mem` — importe-os de `core.base` (`mount core.base.{Heap, Shared};`).
Eles estão documentados aqui porque seu layout é a tripla CBGR
(`ptr`, `generation`, `epoch`) e toda operação neles passa pelo
alocador de `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // entra em pânico em caso de OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // inseguro
```

### Posse {#ownership}

`Heap<T>` possui um proprietário afim. Um argumento passado por valor transfere esse proprietário.
Tomar emprestado com `&Heap<T>` ou `&mut Heap<T>` mantém a posse com o chamador.
Uma vinculação inferida como `let item = Heap.new(value)` carrega o mesmo
contrato de posse que uma vinculação explicitamente tipada.

`into_raw` transfere a alocação para o chamador. Para recuperá-la, passe esse
mesmo ponteiro exatamente uma vez para `Heap.from_raw` com seu tipo de elemento original.

Um heap pode deter uma função ou uma closure. Sua assinatura armazenada inclui os
tipos de parâmetro e de retorno, os contextos exigidos e se a função pode
suspender. Uma operação que espera uma assinatura diferente falha antes que o
callback armazenado seja liberado. Uma closure mantém seus valores capturados vivos até que
seu último proprietário a libere.

Uma `List<Heap<T>>` é proprietária de cada alocação inserida nela. Passar um valor de
heap nomeado para `push` transfere a responsabilidade por liberar essa alocação,
inclusive quando a função que a enviou retorna antes que a lista seja lida.

### Introspecção {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // vaza; retorna ref mutável de tempo de vida estático
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // a época do cabeçalho, não a da referência
```

### Implementações {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (se `T: Clone`),
`Debug`, `Display` (ambos se `T` implementar), `Eq`, `Ord`, `Hash`,
`Default` (se `T: Default`).

A implementação declarada `Heap<T>.clone()` aloca um novo `Heap`
contendo o resultado de `T.clone()`. A nova alocação não torna
esse resultado recursivamente independente: referências aninhadas e handles `Shared`
retêm o compartilhamento especificado pelos seus próprios contratos de clonagem.
Veja [profundidade de cópia](/pt-br/docs/language/memory-model#copy-depth); `T: Clone` por si só
não promete um snapshot profundamente isolado nem suporte em todo backend.

O interpretador rejeita um `Heap.clone()` explícito em sua alocação CBGR
nativa com um diagnóstico de layout de portador; alocações CBGR nativas
não suportam `Heap.clone()` no interpretador.
[Verificações de portador do interpretador](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — contagem atômica de referências {#shared-atomically-ref-counted}

Cada chamada bem-sucedida a `Shared.new(value)` cria uma alocação separada.
Clonar um handle adiciona um proprietário forte da mesma alocação. Se `s` começar como
o único proprietário, `s.ptr_eq(&copy)` retorna `true` para `let copy = s.clone();`.
A contagem forte sobe de um para dois e retorna a um quando `copy` sai de escopo.

Um módulo que declara seu próprio `Shared<T>` pode importar o tipo padrão com
`mount core.base.memory.Shared as SharedAllocation;`. Nesse módulo,
`SharedAllocation.new(37)` chama o construtor padrão e `Shared.new(36)`
chama o construtor declarado localmente.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // incrementa a contagem de referências
s.downgrade() -> Weak<T>            // não incrementa a contagem forte
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; NÃO diz nada sobre weak
s.get_mut() -> Maybe<&mut T>        // Some quando strong == 1 E weak == 0
s.make_unique() -> &mut T           // clone-on-write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok quando único
s.ptr_eq(&other) -> Bool            // mesma alocação, não mesmo valor
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

As duas condições diferem: após um único `downgrade()`,
`is_unique()` permanece `true` (a contagem forte ainda é 1) enquanto `get_mut()`
retorna `Maybe.None` porque existe um observador fraco.

`Weak<T>` carrega a mesma tripla e não mantém o valor vivo:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some enquanto o alvo estiver vivo
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Copiar um handle fraco incrementa `weak_count()` em um. Descartar essa cópia
libera um observador. A alocação permanece disponível para outros observadores
após o último proprietário forte ser descartado, e `upgrade()` então retorna `Maybe.None`.

---

## Protocolo `Allocator` {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Dois aspectos dessa assinatura são fundamentais:

* o protocolo recebe **`size` e `align` separadamente**, não um `Layout` —
  `Layout` é um tipo auxiliar usado por código de contêineres, não faz parte deste
  protocolo;
* `alloc` retorna uma **tripla** `(ptr, generation, epoch)`, não um
  ponteiro nu. Esses são os componentes de ponteiro, geração e época
  necessários para construir uma `ThinRef` validada diretamente a partir da
  resposta do alocador em vez de ler o cabeçalho de volta.

`GlobalAllocator` é a implementação padrão; ele encaminha para
`cbgr_alloc` e funções relacionadas abaixo.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // bytes
    public align_: Int,   // bytes (potência de 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // entra em pânico com entrada inválida
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // falível
    fn from_size(size: Int) -> Layout                       // alinhamento natural
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // layout de [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // layout sequencial
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` entra em pânico com alinhamento inválido (não positivo ou
não potência de 2) ou tamanho negativo — use `try_from_size_align` em qualquer
fronteira de confiança (FFI, entrada desserializada).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // legível por humanos
```

Implementa `Display` (encaminha via `.message()`), `Debug` e `Eq`
(por variante; variantes com carga útil comparam cargas úteis).

### Alocador padrão — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

A liberação e o redimensionamento brutos exigem um escopo inseguro. O chamador detém
exclusivamente o bloco ativo, fornece seu tamanho original ao redimensionar e encerra todos
os usos do endereço antigo em caso de sucesso. Um redimensionamento com falha mantém a alocação
original disponível. `cbgr_dealloc` lê o tamanho a partir do cabeçalho de alocação.

### Alocador com escopo de contexto {#context-scoped-allocator}

Uma função declara `using [AllocationContext]` para usar o alocador de um chamador. Vincule a instância com `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Um escopo aninhado pode fornecer sua própria instância. Ao sair desse escopo, o provedor envolvente é restaurado.

`alloc`, `alloc_zeroed` e `realloc` retornam um ponteiro bruto gravável, a geração da alocação e a época. Passe o ponteiro de volta para o mesmo alocador. Para um `MemStackAllocator`, `reset()` torna os bytes reservados disponíveis para reutilização e `shutdown()` libera o bloco de suporte. Termine de usar quaisquer ponteiros pendentes primeiro. A arena tem um único proprietário. Descartá-la libera o bloco de suporte.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Armazenamentos brutos de largura fixa (`store_byte`, `store_i32`, `store_i64` e
`*ptr = value` bruto) rastreiam concessões de escrita de slots locais nativamente tanto no Nível 1 AOT quanto no
Nível 0, recusando escritas através de ponteiros derivados de empréstimos somente leitura enquanto
preservam concessões de escrita de alocações retidas ao longo de `retain_copy`.

### Estatísticas do heap de slabs {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` cria um heap explícito (ao lado de
`TieredAllocator`, `SimpleAllocator` e `MemStackAllocator`). Seu snapshot
`stats() -> AllocStats` contabiliza alocações bem-sucedidas, desalocações,
mapeamentos grandes diretos, bytes solicitados acumulados e páginas de slab
atualmente mapeadas. A função de escopo de processo `mapped_slab_pages()`
contabiliza os mapeamentos de slab entre esses heaps. Uma página vazia pode
permanecer mapeada para reutilização. Chame `release_empty_pages()` no
proprietário para coletar slots devolvidos e desmapear páginas vazias. O
resultado bem-sucedido fornece o número de páginas liberadas.

Para um bloco ativo obtido diretamente de `cbgr_alloc` ou `cbgr_realloc`, a função insegura `get_header_from_ptr` lê seu cabeçalho CBGR embutido.

---

## Alinhamento {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Não existe `is_aligned(value, align)` — teste-o como
`align_down(value, align) == value`. Os predicados no nível de ponteiro ficam em
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Ponteiros de perigo (hazard pointers) {#hazard-pointers}

Um leitor chama `acquire_hazard(ptr)`, verifica novamente a fonte compartilhada que forneceu o ponteiro e mantém o `HazardGuard` retornado vivo durante todo o acesso. Cada thread pode manter oito guardas. Descartar um guarda libera seu slot para reutilização imediata, em qualquer ordem. O método consumidor `guard.release()` encerra a proteção explicitamente, e `guard.release_in_place()` limpa a publicação de forma idempotente (usado por drops de invólucros como `ThinRefGuard<T>`).

A thread proprietária remove a alocação da publicação compartilhada antes de chamar `unsafe { retire_hazard(ptr, size); }` exatamente uma vez. Passe um bloco obtido de `core.mem.allocator.cbgr_alloc` ou do intrínseco de baixo nível `core.intrinsics.runtime.cbgr.cbgr_allocate` e seu tamanho positivo original. Uma varredura libera o armazenamento CBGR subjacente depois que o último guarda que protege o endereço for descartado. `force_reclaim_all()` varre aposentadorias pendentes de todas as threads. `cleanup_thread_hazards()` libera o registro da thread chamadora. Guardas que permanecem ativos continuam protegendo suas alocações.

A desreferenciação verificada por meio de `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` ou `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` retorna um `ThinRefGuard<T>` `affine` com escopo (implementando `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` e `Drop`). Após rejeitar ponteiros nulos e ausência de capacidade de leitura, `try_deref` publica um ponteiro de perigo com ordenação `SeqCst` antes de executar a validação completa de geração e época em todo nível de execução, incluindo AOT (sem desvio apenas para nulo), e retém o slot de perigo publicado dentro de `ThinRefGuard<T>` ao longo de todas as leituras até que o guarda seja descartado. Empréstimos derivados através de `*guard` ou `guard.as_ref()` ficam estaticamente vinculados ao escopo do guarda (`E312` rejeita empréstimos que escapam). `Heap<T>.drop` e `cbgr_dealloc` coordenam a aposentadoria através de `core.mem.hazard`: a geração é revogada imediatamente enquanto a destruição da carga útil e a desalocação física são adiadas até que todos os guardas de perigo ativos sejam liberados, recuperando deterministicamente quando o último guarda protetor é descartado.

### Domínio de perigo, guarda e API de aposentadoria CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` e `force_reclaim_all` são reexportados em `core.mem`. Monte `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` e as constantes de ajuste diretamente de `core.mem.hazard`.

```verum
// Handle global do domínio de perigo no processo (monte de core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // fetch-add AcqRel; retorna a época anterior
    public fn current_epoch(&self) -> Int;   // carga Acquire
}

// Verificação em caminho rápido: true assim que qualquer thread tiver publicado um ponteiro de perigo
public fn hazard_domain_active() -> Bool;

// Guarda afim de publicação em slot único
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotente; aciona recuperação se houver aposentadorias pendentes
}

// Aquisição, aposentadoria, recuperação e encerramento de thread
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Função | Comportamento |
|---|---|
| `retire_hazard(ptr, size)` | Invalida a geração CBGR e enfileira `ptr` (de `cbgr_alloc` ou `core.intrinsics.runtime.cbgr.cbgr_allocate`) para `cbgr_deallocate` diferido; aciona `force_reclaim_all()` assim que `RETIRED_THRESHOLD` for atingido. Entra em pânico se `ptr` for nulo ou `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Usada por `cbgr_dealloc`. Segue o caminho rápido diretamente para `cbgr_deallocate` quando nenhum domínio de perigo está ativo; caso contrário, revoga a geração (`SeqCst`) e libera imediatamente se estiver desprotegido, ou enfileira se qualquer `HazardGuard` ativo fixar `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Usada por `Heap<T>.drop`. Revoga a geração (`SeqCst`) primeiro e, então, executa `drop_fn(ptr)` e `cbgr_deallocate` imediatamente quando desprotegido, ou adia tanto a destruição da carga útil quanto a desalocação até que o último guarda protetor seja descartado. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Avança ou lê atomicamente o contador de época do domínio de perigo (`AcqRel` / `Acquire`). |

### Observabilidade — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // endereços protegidos não nulos distintos em todas as threads
    retired_count:   Int,    // aposentadorias pendentes em todas as threads
    thread_count:    Int,    // threads registradas
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Constantes {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // quantidade de slots por thread
const RETIRED_THRESHOLD:          Int = 64;     // amortiza o custo da varredura
const MAX_THREADS:                Int = 256;    // limite global
```

---

## Gerenciador de épocas {#epoch-manager}

Um único gerenciador global, acessado através da variável estática `GLOBAL_EPOCH` em vez
de através de um construtor `global()`:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Invólucros no nível do módulo sobre a mesma estática — prefira estes.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Os contadores globais de época e de reinício cíclico (wraparound) são lidos do mesmo gerenciador que registra as mudanças de geração. Um avanço atualiza os contadores antes de invocar os callbacks registrados. O gerenciador captura um snapshot da sua lista de callbacks sob o bloqueio e libera o bloqueio antes de invocar os callbacks. Remover um callback impede que ele entre em snapshots subsequentes.

`MemHeaderView.from_header(&header)` captura as flags de alocação quando o snapshot é criado. Chamar `flags()` nesse snapshot retorna o valor capturado mesmo após alterações posteriores no cabeçalho.

A correspondência de épocas é uma parte separada da validação do snapshot. O alocador em ponte do interpretador
e o alocador CBGR nativo usam um emissor de gerações limitado:
a alocação recusa o esgotamento em vez de dar a volta, e aposentar uma alocação
define sua geração como zero. Uma solicitação explícita de geração usa o mesmo
emissor e gera uma falha em tempo de execução quando esgotado; ela não revoga alocações
existentes. Essas regras não tornam seguro o acesso a metadados já liberados.

Para o gerenciador de épocas da biblioteca padrão:

* o contador é **`UInt64`**, mas apenas seus 16 bits baixos chegam a uma
  referência — essa é a metade `EPOCH_MAX: UInt16 = 0xFFFF` de
  `epoch_and_caps`;
* ele avança quando algo chama `increment_epoch()`, não em um temporizador.
  `DEFAULT_SYNC_INTERVAL = 1000` é uma contagem de **verificações** entre
  recargas no `EpochCache` por thread, não milissegundos.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Controles determinísticos de época apenas para testes
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Capacidades {#capabilities}

`core.mem.capability` (reexportado integralmente em `core.mem`) define o reticulado monotônico de capacidades transportado nos 16 bits baixos de cada `ThinRef` e `FatRef`. As capacidades só podem ser atenuadas (restringidas) — uma vez removido, um direito não pode ser restaurado sem criar uma nova referência a partir de um proprietário com privilégio superior.

```verum
// Os bitflags brutos, um por capacidade.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // bits 8..15 não são atribuídos

// Combinações nomeadas, definidas em termos dos bits acima.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Invólucro com segurança de tipos sobre os oito bits de capacidade de memória.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Auxiliares de capacidade (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Todas as funções auxiliares abaixo são reexportadas a partir de `core.mem`:

| Categoria | Função | Semântica |
|---|---|---|
| **Contenção** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` quando `(flags & cap) != 0`. |
| **Contenção** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` quando todo bit em `required` está presente em `flags`. |
| **Atenuação** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Mantém apenas os bits em `flags & mask` (estreitamento monotônico). |
| **Atenuação** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Limpa os bits especificados (`flags & !to_remove`). |
| **Predicados** | `can_delegate(flags: UInt16) -> Bool` | Testa `CAP_DELEGATE`. |
| **Predicados** | `can_revoke(flags: UInt16) -> Bool` | Testa `CAP_REVOKE`. |
| **Predicados** | `is_borrowed(flags: UInt16) -> Bool` | Testa `CAP_BORROWED`. |
| **Predicados** | `can_mutate(flags: UInt16) -> Bool` | Exige **ambos** `CAP_MUTABLE` e `CAP_WRITE`. |
| **Predicados** | `can_execute(flags: UInt16) -> Bool` | Testa `CAP_EXECUTE`. |
| **Delegação** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Retorna `Maybe.Some(requested)` sse `can_delegate(parent_caps)` e `has_all_capabilities(parent_caps, requested)`; caso contrário `Maybe.None`. |
| **Revogação** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Retorna `Maybe.Some(caps & !to_revoke)` sse `can_revoke(caps)`; caso contrário `Maybe.None`. |
| **Predefinições** | `owned_capabilities() -> UInt16` | Retorna `CAP_OWNED`. |
| **Predefinições** | `shared_borrow_capabilities() -> UInt16` | Retorna `CAP_BORROW_SHARED`. |
| **Predefinições** | `mutable_borrow_capabilities() -> UInt16` | Retorna `CAP_BORROW_MUT`. |
| **Validação** | `validate_read(flags: UInt16) -> Bool` | Exige `CAP_READ`. |
| **Validação** | `validate_write(flags: UInt16) -> Bool` | Exige ambos `CAP_WRITE` e `CAP_MUTABLE`. |
| **Validação** | `validate_execute(flags: UInt16) -> Bool` | Exige `CAP_EXECUTE`. |
| **Empacotamento** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Empacota época nos bits 16..31 e capacidades nos bits 0..15. |
| **Empacotamento** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Extrai a época de 16 bits superiores de uma palavra de referência. |
| **Empacotamento** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Extrai as capacidades de 16 bits inferiores de uma palavra de referência. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // sem CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Embutida nos **16 bits baixos** do campo `epoch_and_caps` das
referências — `unpack_caps` é `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` compila para uma referência com apenas `CAP_READ`
definido; tentativas de chamar um método de escrita atingem uma verificação em tempo de compilação contra
o conjunto de capacidades exigido pelo método.

---

## `GenerationalArena` {#generationalarena}

Uma **arena linear (bump) sobre bytes**, não um slotmap: ela não é genérica, entrega
endereços brutos (`Int`) em vez de handles tipados, e não existe
`ArenaHandle`, `insert`, `get` ou `remove`. Nada é liberado individualmente —
`reset()` libera quaisquer blocos aposentados, reutiliza o buffer ativo e incrementa
um contador de geração compartilhado para invalidar todas as referências pendentes
para a arena de uma só vez.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // endereço; 0 em caso de falha
a.alloc_aligned(size: Int, alignment: Int) -> Int // sem autocrescimento neste caminho
a.reset()                     // libera blocos aposentados, reutiliza buffer ativo, incrementa geração
a.destroy()                   // libera todos os blocos e marca a arena como destruída

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Salva e reverte uma posição linear (bump) entre blocos dentro de uma geração.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false se obsoleto ou se reset() interveio
```

### Crescimento por blocos fixados {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` cria uma arena de tamanho fixo via
`ArenaConfig.fixed(capacity)`. Quando construída com uma `ArenaConfig`
expansível (como `ArenaConfig.default()` ou
`ArenaConfig.custom(initial, max, growth)`), `alloc(size)` usa
**crescimento por blocos fixados**: quando o bloco ativo não consegue atender a uma
solicitação, a arena aloca um novo bloco zerado e fixa o bloco
anterior no lugar em vez de realocar ou liberar a memória anterior. Ponteiros brutos
existentes e handles internos `ArenaRegion` portanto permanecem válidos em
seus endereços exatos até serem revertidos via `restore()`, invalidados via
`reset()` ou liberados via `destroy()`.

- `alloc(size)` cresce até `config.max_capacity` em todos os blocos ativos;
  definir `max_capacity == 0` em `ArenaConfig.custom` seleciona **crescimento
  ilimitado** (limitado apenas pela alocação do SO e pelos limites inteiros).
- `alloc_aligned(size, alignment)` **não** aciona autocrescimento — ela
  retorna `0` quando a alocação alinhada excede a capacidade do bloco
  ativo (ou quando `alignment` é não positivo ou não é potência de dois).
  Dimensione previamente a capacidade inicial quando as alocações exigirem alinhamento além de
  `ARENA_ALIGNMENT`.
- `used()` e `capacity()` relatam totais em **todos os blocos ativos**
  (o ativo mais os blocos fixados aposentados).
- `remaining()` relata os bytes restantes do **bloco ativo** antes
  do crescimento (`active_capacity - active_used`).
- `contains_ptr(ptr)` verifica o pertencimento do endereço tanto no bloco
  ativo quanto em todos os blocos fixados aposentados (apenas verificação de endereço; não
  valida a geração).

### Snapshots, reinicialização e encerramento {#snapshots-reset-and-teardown}

`snapshot()` captura a posição da arena entre blocos (total de bytes usados,
índice do bloco ativo, deslocamento do bloco ativo, contagem de alocações, geração e
revisão de reversão). `restore(snap)` reverte através das fronteiras de blocos quando a
arena cresceu após o snapshot: ela libera o bloco ativo e quaisquer blocos aposentados
mais novos, restaura o bloco do snapshot como ativo e reverte
seu ponteiro linear (bump) e `alloc_count`. `restore` retorna `false` se o
snapshot estiver obsoleto (arena diferente, `reset()` ou `destroy()` interveniente,
ou um snapshot de um ramo de reversão descartado).

`restore` reverte **sem** incrementar a geração, de modo que referências brutas
para o intervalo revertido tornam-se inválidas por endereço (e blocos liberados são
desmapeados) sem falhar uma verificação de geração CBGR; handles internos `ArenaRegion`
também registram revisões de reversão para que alocações descartadas nunca sejam
revividas. `reset()` é a operação que avança a geração para que o CBGR
detecte referências obsoletas: ela libera todos os blocos aposentados, zera a contabilidade
de aposentados, reinicia o ponteiro linear (bump) e `alloc_count` do buffer ativo para
`0` mantendo o buffer ativo mapeado para reutilização, e incrementa
`generation` e `reset_count`.

`GenerationalArena` não possui implementação de `Drop`: chame `destroy()`
explicitamente para liberar tanto os blocos aposentados quanto o buffer ativo e marcar a
arena como destruída (`is_destroyed() == true`).

`GenerationalArena` **não** implementa `Allocator` — para instalar um
alocador linear (bump) para um escopo, use `MemStackAllocator` (veja
[o alocador com escopo de contexto](#context-scoped-allocator)).

Arenas são a escolha idiomática para:
- Árvores AST (tempos de vida do analisador sintático)
- Objetos de motor de jogo (com escopo de quadro)
- Dados com escopo de requisição (tarefas de servidor web)

### Configuração — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // bytes
    max_capacity:     Int,    // bytes; 0 = crescimento ilimitado
    growth_factor:    Int,    // porcentagem; 200 = dobra no crescimento
};
```

| Construtor | Inicial / máximo / crescimento |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (sem crescimento) |
| `ArenaConfig.custom(initial, max, growth)` | bytes explícitos; `max == 0` permite crescimento ilimitado |

### Erros — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // formatador legível por humanos
```

Implementa `Display` (encaminha via `.message()`), `Debug` (renderiza a
variante e as chaves da carga útil), `PartialEq` e `Eq`.

### Constantes {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = dobra
const ARENA_ALIGNMENT:        Int = 8;            // palavra de 64 bits
const ARENA_GEN_INITIAL:      Int = 1;            // corresponde a GEN_INITIAL do CBGR
```

---

## Alocador de segmentos (interno) {#segment-allocator-internal}

```verum
// Constantes de particionamento
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Bytes de estado da fatia
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Tipos de segmento
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // ao lado de SliceInfo por fatia
```

As alocações são agrupadas em `BIN_COUNT` (73) classes de tamanho espaçadas em
intervalos de ~12,5% (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats` e os auxiliares
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin` e
`fragmentation_percent` em `size_class.vr`). Objetos pequenos vêm de
segmentos locais à thread por meio de `segment_alloc`; alocações
médias/grandes são contabilizadas separadamente.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Ciclo de vida
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Chaves de codificação de ponteiros de freelist (reexportadas de `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Alocação (Nível 0: por meio de `cbgr_alloc` do CBGR em vez de diretamente)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Observabilidade
get_heap_stats() -> HeapStats
```

`heap_alloc` retorna `(ptr, generation, epoch)`. Para uma alocação de slab, a geração é a geração base da página mais seu contador de slots. Uma alocação enorme dedicada obtém ambos os valores do cabeçalho do segmento. Passe a geração e a época salvas para `heap_free_validated`. Cada operação de heap toma emprestado o heap da thread atual pela duração da chamada. Um chamador que obtém uma referência mutável com `get_heap` deve liberá-la antes da próxima operação de heap ou do encerramento. A primeira alocação obtém o ID da thread atual do SO. Um ID indisponível produz `ThreadIdUnavailable`. Ler estatísticas deixa um heap não inicializado intacto.

`init_encoding_keys()` semeia a chave de codificação de ponteiros do heap do processo (`ENCODE_KEY`) a partir da fonte de entropia do SO via `core.sys.common.random_bytes`, executando uma nova tentativa limitada de 2 tentativas para valor não nulo e instalando a chave com uma operação atômica compare-and-swap (`AcqRel`/`Acquire`). A chamada é idempotente, e cada página de slab inicializada possui sua chave selecionada, portanto tentar novamente a fonte de entropia não pode invalidar links de freelist existentes. `encoding_keys_are_seeded() -> Bool` é um predicado de status de 1 bit que informa se a chave de codificação de ponteiros do heap do processo foi semeada sem divulgar nenhum bit da chave. Ambas as funções são reexportadas de `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // todos os campos zerados — inicializador de bootstrap
```

### Erros — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | legível por humanos |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | impl `From` |

Implementa `Display` (encaminha via `.message()`), `Debug` e `Eq`
(por variante; variantes com carga útil comparam cargas úteis).

### Constantes {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (caminho rápido livre de bloqueios)
const PAGE_HEADER_SIZE:          Int    = 128;   // declarado em size_class.vr,
                                                 // onde blocks_per_page o utiliza

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Cada thread é proprietária de seu heap. Uma liberação entre threads adiciona o bloco devolvido à lista atômica de sua página proprietária.

Cada página de slab reserva 128 bytes (`PAGE_HEADER_SIZE`) para seu
`HeapPageHeader`. Seu armazenamento contíguo de blocos é seguido por um byte
de geração por bloco. `blocks_per_page(bin)` leva em conta ambas as regiões.
Uma página de 64 KiB comporta 7.267 blocos de oito bytes.

`PageQueue.peek()` retorna o endereço mapeado da página frontal. Os métodos inseguros `push_front`, `push_back` e `remove` exigem uma fila com posse exclusiva. Uma página vinculada deve permanecer mapeada no mesmo endereço até a remoção. Remover uma página que pertence a outra fila retorna `false` e preserva ambas as filas.

---

## Tipos de erro do CBGR {#cbgr-error-types}

A superfície de validação de referências retorna dois tipos de erro: o registro `UseAfterFreeError` e o tipo soma de 4 variantes `RevocationError`.

### `UseAfterFreeError` — tipo registro {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` retorna a geração e a época armazenadas na referência.
`actual_snapshot()` retorna `Maybe.Some((generation, epoch))` quando a verificação
observou ambos os valores. Uma referência nula, uma recusa de capacidade, uma incompatibilidade de proprietário
ou uma verificação de alocação que returned apenas um booleano carrega `Maybe.None`.
`type_name()` identifica o tipo de valor. `message()` descreve a recusa.
Implementa `Display`, `Debug`, `PartialEq` e `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Use `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
quando ambos os valores observados estiverem disponíveis. `null_pointer(type_name)` e
`capability_violation(capability, type_name)` constroem os diagnósticos
correspondentes. `Display` e `Debug` incluem a mensagem.

### `RevocationError` — tipo soma com 4 variantes {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Implementa `Display`, `Debug`, `PartialEq` e `Eq`.

---

## Anel de auditoria de capacidades {#capability-audit-ring}

O sistema CBGR registra toda transição de estado de capacidade como um
`CapEvent` e o confirma em um anel livre de bloqueios de produtor único / múltiplos
consumidores (`cap_audit_ring.vr`). Observadores — manipuladores post-mortem de pânico,
monitores de runtime e UIs de depurador — leem eventos recentes
via `recent(n)`.

### `CapEventKind` — marcador de 6 variantes {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // capacidade revogada (ex.: escrita→leitura)
    | Attenuate      // capacidade restringida (subconjunto retido)
    | RefIncr        // incremento de contagem de referências
    | RefDecr        // decremento de contagem de referências
    | GenBump        // campo de geração incrementado (caminho de liberação)
    | EpochAdvance   // incremento de época para segurança contra wraparound
    ;
```

### `CapEvent` — registro de 8 campos {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // atribuído pelo anel ao confirmar; 0 = não confirmado
    ptr_id:              UInt64,    // endereço do ponteiro de usuário CBGR, como id estável
    generation_before:   UInt32,
    generation_after:    UInt32,    // igual quando o evento não o incrementa
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // igual quando o evento não altera caps
    timestamp_ns:        UInt64,    // relógio monotônico; 0 quando não suportado
};
```

O último campo é um **timestamp**, não uma época — o anel registra quando uma
transição ocorreu, e a época não faz parte do evento.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | retorna seq=0 |
| `event.bumped_generation() -> Bool` | true para Revoke + GenBump |


`bumped_generation()` é **orientado ao tipo**, não à diferença: ele retorna
`true` se e somente se o tipo for `Revoke` ou `GenBump`, independentemente de
os valores de geração antes/depois virem a diferir. Essa semântica baseada em intenção
corresponde ao contrato do comentário de documentação e é fixada na suíte de
auditoria.

### API do anel {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // potência de 2 para módulo eficiente

is_enabled() -> Bool
enable()                                         // idempotente
disable()
count() -> UInt64                                // última sequência reservada desde a reinicialização
recent(n: Int) -> List<CapEvent>                 // limitado por min(n, preenchimento do anel)

// Cada escritor recebe apenas os campos que seu próprio tipo pode alterar, e cada
// um retorna a sequência de confirmação (0 quando o anel está desativado).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global; ptr_id = 0

commit(event: CapEvent) -> UInt64                // cauda compartilhada dos escritores
```

`count()` retorna a última sequência reservada. Um escritor ainda pode estar publicando esse evento quando o contador é lido. Desativar o registro preserva o contador e as entradas existentes.

`recent(n)` examina no máximo 256 slots e retorna eventos em ordem crescente de sequência. Uma solicitação não positiva retorna uma lista vazia. Um leitor toma um slot enquanto copia sua carga útil e ignora um slot ocupado ou sobrescrito. Cada evento retornado é um snapshot independente, de modo que confirmações posteriores e uma reinicialização de teste preservam o conteúdo já retornado.

Na raiz agregadora `core.mem`, os auxiliares sem prefixo do anel são
reexportados como `commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit` e `cap_audit_is_enabled`.

---

## Diagnósticos somente leitura {#read-only-diagnostics}

`core.mem.diagnostics` é a superfície de introspecção — sem operações
mutantes. Usada por manipuladores post-mortem de pânico, monitores de runtime
e integrações com depuradores.

### `MemHeaderView` — snapshot de um cabeçalho de alocação {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 16 bits baixos de epoch_and_caps do cabeçalho
    capabilities: UInt16,   // 16 bits altos da mesma palavra
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — entrada de rastreamento de pilha {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // vazio quando a simbolização falhou
    file:                Text,   // vazio quando o mapa de origem não encontrou
    line:                Int,    // indexado em 1; 0 = desconhecido
    column:              Int,    // indexado em 1; 0 = desconhecido
    instruction_pointer: UInt64, // 0 é o sentinela de "sem quadro"
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // quadro não simbolizado
}
```

### Funções {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

A fiação do lado do produtor (escrever snapshots `MemHeaderView` a partir do
alocador em cada `cbgr_alloc`, preencher a pilha de chamadas a partir das informações de
depuração VBC) é de responsabilidade do alocador CBGR e do depurador do
interpretador — eles são testados separadamente.

---

## Operações brutas de memória {#raw-memory-operations}

Existem duas famílias, e elas não são intercambiáveis.

`core.intrinsics.memory` — que recebe referências, rebaixada para a intrínseca
LLVM de mesmo nome:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // segura para sobreposição
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — que recebe **endereços**, com um
fallback no interpretador escrito em Verum, para código que mantém um endereço
bruto em vez de uma referência:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // segura para sobreposição
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // terminado em NUL
fn strcmp(a: Int, b: Int) -> Int
```

Ambas ignoram o CBGR. Use apenas em implementações de alocadores, fronteiras
FFI ou quando você puder provar a segurança por outros meios.

Quando operações brutas de palavra de 8 bytes (`ptr_read`, `ptr_write`) acessam um ponteiro
exportado de `List<Int>.as_ptr()` / `as_mut_ptr()` ou uma memória de suporte no heap de slots
de valor de `Deque<Int>`, o runtime rastreia o intervalo de suporte exportado entre o Nível 0 e o
Nível 1 (preservando a codificação/decodificação de slots de `Value` do Verum e revogando projeções
antes que a memória de suporte seja liberada) sem alterar a semântica simples de palavra de máquina para
memória bruta de `cbgr_alloc`, `List<Byte>` empacotada ou buffers externos.

`core.base.memory.zero(&mut first, count)` exige um escopo inseguro. O
chamador fornece uma alocação exclusivamente gravável cobrindo `count` valores
consecutivos e garante que bytes zero formem uma representação válida de cada
valor. A contagem deve ser não negativa e a contagem total de bytes deve caber em
`Int`. A operação sobrescreve os valores anteriores sem executar seus
destrutores.

---

## Constantes {#constants-3}

```verum
// Layout e sinalizadores de AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Constantes de bits de AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // período de ressincronização do cache de época

const SSO_CAPACITY:    Int = 23;              // core.text — capacidade inline
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // isto é, 16 páginas do SO de 4 KiB
```

`PAGE_SIZE` aqui é a página do **alocador**, não a página do SO; a de 4096 bytes
é `core.sys.common.PAGE_SIZE` (um `USize`).

---

## Erros {#errors}

Os três tipos de erro são declarados uma única vez cada, acima: `UseAfterFreeError`
e `RevocationError` em [Tipos de erro do CBGR](#cbgr-error-types),
`AllocError` em [protocolo `Allocator`](#allocerror).

Em uma violação do CBGR, o runtime:
1. Constrói um `UseAfterFreeError` com contexto de diagnóstico completo.
2. Invoca o manipulador de pânico instalado (padrão: abortar com rastreamento
   de pilha).

---

## Níveis de execução do CBGR {#cbgr-execution-tiers}

O seletor próprio de `core.mem` é `CbgrTier` — quatro variantes, não duas, e
não existe `ExecutionMode` ou `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // validação completa
    | BaselineJit
    | OptimizingJit
    | Aot            // validação mínima
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

As sondas de runtime residem em `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true apenas sob o interpretador VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT baseline,
                               // 2 = JIT otimizado, 3 = AOT
```

Sob AOT ambos são constantes em tempo de compilação. O nível afeta como a verificação CBGR
é produzida, não se ela é executada:

- **Interpretador**: verificação em software a cada desreferenciação, via opcodes VBC
  `Deref` / `DerefMut` — o caminho seguro por padrão, porque
  o interpretador valida toda referência independentemente do
  nível CBGR estático da referência.
- **AOT**: cada nível CBGR é rebaixado para uma sequência de código distinta em
  LLVM IR. Referências de Nível 0 emitem o padrão load-compare-branch;
  referências de Nível 1 provadas seguras pela análise de escape são elididas para uma
  carga direta (0 ns); referências `&unsafe T` de Nível 2 compilam para uma
  carga direta sem verificação.

Não existe nível JIT intermediário; um programa Verum executa ou no
interpretador ou como código nativo compilado em AOT. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` e os valores `1` / `2` de `get_tier` são nomes
reservados que não são selecionados nem retornados — trate um nível diferente de zero como
"compilado", não como "compilado com JIT".

---

## Veja também {#cross-references}

- **[Linguagem → modelo de memória](/pt-br/docs/language/memory-model)** — a visão no nível do usuário.
- **[Linguagem → referências](/pt-br/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Linguagem → CBGR](/pt-br/docs/language/cbgr)** — modelo conceitual.
- **[Arquitetura → arquitetura interna do CBGR](/pt-br/docs/architecture/cbgr-internals)** — estruturas de dados + algoritmos.
- **[intrinsics](/pt-br/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/pt-br/docs/stdlib/sys)** — `os_alloc` / `os_free` no nível do SO sob o alocador de segmentos.