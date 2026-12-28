---
sidebar_position: 3
title: Bytecode VBC
description: "Documentação do Verum: Bytecode VBC."
locale: "pt-br"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/pt-br/docs/architecture/vbc-bytecode"
---

# VBC — Verum Bytecode {#vbc-verum-bytecode}

O VBC (Verum Bytecode) é a representação intermediária unificada do
Verum. Todo programa é rebaixado para VBC; a partir daí, o interpretador
o executa diretamente (Nível 0) ou o backend AOT o rebaixa para LLVM IR
(Nível 1). O mesmo formato de módulo também transporta kernels de GPU
rebaixados via MLIR para PTX / HSACO / SPIR-V / Metal.

## Início rápido {#quick-start}

Execute um kernel compacto com laço e ramificação no Nível 0 (`verum run --interp`) ou inspecione seu bytecode de registradores rebaixado com `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Objetivos de projeto {#design-goals}

1. **IR única** — O VBC é tanto o bytecode quanto o alvo de rebaixamento;
   não existe uma MIR separada no pipeline principal.
2. **Tipada** — todo valor e registrador possui um tipo que o verificador
   pode checar.
3. **Ciente de CBGR** — verificações de geração / época / capacidade
   (CBGR — referências geracionais baseadas em capacidades) são opcodes
   explícitos (`Ref`, `Deref`, `ChkRef`, `RefChecked`, `RefUnsafe`,
   `DropRef`), para que as decisões de nível sobrevivam até o backend.
4. **Ciente de tipos cúbicos** — tipos de caminho e transportes possuem
   opcodes que o gerador de código apaga para a identidade em builds de
   lançamento.
5. **Portátil** — serializável para distribuição (arquivos compilados
   `.vbca` carregam VBC + metadados + certificados de prova opcionais).

## Inspecionando VBC na prática {#inspecting-vbc}

| Objetivo | Comando | Observações |
|---|---|---|
| Executar diretamente no interpretador VBC de Nível 0 | `verum run --interp src/main.vr` | Ignora a geração de código LLVM para ciclos de edição e execução em menos de um segundo |
| Verificar a versão do formato VBC do compilador e a compatibilidade de arquivos | `verum vbc-version <ARCHIVE>` | Imprime a versão do esquema/formato VBC de um arquivo `.vbca` |
| Medir tempos de compilação por fase (incluindo o rebaixamento para VBC) | `verum build --timings` | Detalha análise sintática, verificação de tipos, rebaixamento para VBC e geração de código LLVM |
| Inspecionar decisões de promoção de nível de referência CBGR | `verum analyze --escape` | Mostra quais referências `&T` são promovidas de `Ref` para `RefChecked` |

## Mapa de opcodes {#opcode-map}

As tabelas do VBC declaram **249 opcodes primários** e **973 sub-opcodes** em **20 tabelas de extensão** (`crates/verum_vbc/src/instruction.rs`).
Esses números incluem as entradas reservadas.

O byte `0x82` é reservado na tabela de opcodes primários. Uma entrada de cache não pode determinar a função a ser chamada.

| Faixa          | Família                     | Opcodes representativos |
|----------------|-----------------------------|-------------------------|
| 0x00 – 0x0F    | Carga / movimentação / conversão | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Aritmética inteira e estendida | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Aritmética de ponto flutuante e estendida | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bit a bit + aritmética genérica | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Comparação                  | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Fluxo de controle           | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objetos / coleções          | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Referências CBGR**        | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / texto / referências tipadas | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Despacho genérico           | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Casamento de padrões e lógica | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Assincronia / concorrência estruturada | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Contexto / capacidade / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteração / texto / conjuntos | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Exceções / contratos / cúbico / canais | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscalls / atômicos / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Sistema / tempo / Mach / sincronização | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensor / ML           | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Os slots de opcode `0xF4–0xF7` e `0xFE–0xFF` não estão atribuídos. Os
opcodes de tensor de nível superior legados foram consolidados em
`TensorExtended` (`0xFC`), liberando `0xF0–0xF3` para extensões de tempo
de plataforma, SO/runtime, Mach VM e sincronização.

### Tabelas de opcodes estendidos {#extended-opcode-tables}

Opcodes de prefixo primário despacham para tabelas de sub-opcodes de
segundo byte:

- **`TimeExtended` (0xF0)** — relógios monotônico, em tempo real,
  monotônico bruto, de CPU de thread/processo, suspensão em
  nanossegundos/milissegundos e `Rdtscp` (`TimeSubOpcode`, 8 operações).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropia e RNG, observação de sinais Linux, consulta de nível de
  execução, quadros de backtrace, ambiente/argv, operações de slot de
  contexto e esperas por prontidão de E/S (`SysSubOpcode`, 32 operações).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), semáforos Mach, mensagens de erro e
  `SleepUntil` (`MachSubOpcode`, 9 operações).
- **`SyncExtended` (0xF3)** — espera/despertar futex, spinlocks,
  park/unpark, grupos de espera, RMW atômico, barreiras de
  thread/compilador e acesso a slots TLS (`SyncSubOpcode`, 23 operações).
- **`TensorExtended` (0xFC)** — espaço de nomes unificado de instruções
  de tensor sustentado por `TensorSubOpcode` (152 operações: matmul,
  batch matmul, convolução, einsum, softmax, layer norm, batch norm,
  reduções, indexação, auxiliares de regex/geometria) e pela tabela de
  transbordo `TensorExtSubOpcode` (17 operações: `RmsNorm`,
  `FlashAttention`, `Fft`, `Scatter`, visões contíguas, ganchos de
  permissão).
- **`GpuExtended` (0xF8)** — disparo de kernels, sincronização, memcpy,
  gerenciamento de streams e eventos, alocação em dispositivo
  (`GpuSubOpcode`, 97 operações).
- **`CubicalExtended` (0xDE)** — caminho / intervalo / univalência
  (`CubicalSubOpcode`, 19 operações): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 operações SIMD, incluindo `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. A contagem de variantes é fixada pelo teste de regressão
  `simd_meta_count_pinned_at_sixty_seven` em `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — extensões por família.
- **`Extended` (0x1F)** — byte de extensão de propósito geral para
  instruções de primeira classe que não se encaixam em nenhum espaço de
  nomes de família único (`ExtendedSubOpcode`, 109 operações). Formato
  em fio `[0x1F] [sub_op:u8] [operands...]`. O sub-op `0x00` é
  reservado como âncora de compatibilidade futura; codificadores não o
  emitem, e decodificadores o aceitam como um no-op.

#### Prefixo de comprimento de operando estendido {#extended-operand-length-prefix}

Famílias com prefixo de comprimento incluem operações aritméticas, de
FFI, memória, CBGR, tensores e GPU. Seu formato em fio é:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

A contagem de bytes permite que um decodificador estrutural localize a
instrução seguinte mesmo quando precisa apenas copiar a carga útil. O
opcode de propósito geral `Extended` usa um formato diferente cujo
sub-opcode determina os operandos diretamente.

Em tempo de execução, cada registrador, inteiro e operando de ponto
flutuante deve caber dentro da função atual. Um operando truncado
dispara `InvalidBytecode` em seu contador de programa inicial, mesmo
quando outra função segue imediatamente no módulo.

### Opcodes de fatia (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Fatias no VBC são valores `FatRef` que carregam metadados
`(ptr, len, elem_size)` no campo `reserved` (`0 = Value com NaN-boxing`,
`1/2/4/8 = passo inteiro bruto`, `0x84/0x88 = floats empacotados`). Os
sub-ops correspondentes são:

| Sub-op             | Código | Formato                                  | Notas |
|--------------------|--------|------------------------------------------|-------|
| `RefSlice`         | 0x00   | `dst, src, start, len`                   | Sub-referência de um array/lista; infere o passo a partir do `ObjectHeader` de origem. |
| `RefInterior`      | 0x01   | `dst, base, field_offset:u32`            | Referência interior de struct. |
| `RefArrayElement`  | 0x02   | `dst, base, index`                       | Referência de elemento de array. |
| `RefTrait`         | 0x03   | `dst, src, vtable_id:u32`                | Ponteiro gordo de objeto de trait. |
| `Unslice`          | 0x04   | `dst, slice_ref`                         | Extrai o ponteiro bruto. |
| `SliceLen`         | 0x05   | `dst, slice_ref`                         | Lê `metadata` do `FatRef`. |
| `SliceGet`         | 0x06   | `dst, slice_ref, index`                  | Ciente do passo (respeita `reserved`). |
| `SliceGetUnchecked`| 0x07   | `dst, slice_ref, index`                  | Idem, sem verificação de limites. |
| `SliceSubslice`    | 0x08   | `dst, src, start, end`                   | Subfatiamento ciente do passo. |
| `SliceSplitAt`     | 0x09   | `dst1, dst2, src, mid`                   | Dois `FatRef`s `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A   | `dst, ptr, len, stride:u8`               | Constrói um `FatRef` iniciando no ponteiro bruto com o passo de elemento especificado (1, 2, 4 ou 8 bytes). |

`TextSubOpcode::AsBytes` (`0x34`, sob `TextExtended` 0x79) é o alvo de
despacho para `text.as_bytes()`, independentemente de o valor ser uma
string pequena com NaN-boxing ou um `Text` alocado em heap. Ele
materializa um `FatRef` de fatia de bytes com `elem_size = 1`, copiando
os seis bytes embutidos de uma string pequena para um novo buffer no
heap para que a referência retornada tenha um endereço estável.

As maiores tabelas são `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) e
`CbgrSubOpcode` (60).

## Formato do módulo {#module-format}

Um módulo VBC possui um layout autodescritivo:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        campo de bits
  module_name_offset: deslocamento na tabela de strings
string_table:   strings UTF-8 únicas, com a string vazia no deslocamento 0
type_table:     lista de tipos internados
const_table:    lista de constantes internadas
function_table: lista de definições de funções
  cada função:
    nome, assinatura, tipos locais, bytecode, informações de depuração
proof_certificates:  opcional — para @verify(certified)
metadata:            atributos em nível de módulo
```

O bytecode de módulo oferece suporte a compressão LZ4 e Zstd. O
carregamento constrói tabelas e bytecode decodificados; o formato não
promete desserialização zero-copy.

### Compatibilidade de arquivos e visibilidade de campos {#archive-compatibility-and-field-visibility}

O formato binário atual de módulo VBC é **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` em `crates/verum_vbc/src/format.rs`). O contêiner
externo `.vbca` carrega sua própria versão, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` em
`crates/verum_vbc/src/archive.rs`), que adiciona páginas comprimidas de
intervalos de bytes de constantes/tipos compartilhados
(`ArchiveFlags::SHARED_BASE`, decodificadas via
`crates/verum_vbc/src/archive/compact.rs`) com sequências delta de
preditor de bytes reversíveis, de modo que módulos dentro de um arquivo
reutilizem prefixos comuns de tabela sem rearmazenar bytes idênticos.

Os arquivos auxiliares de metadados do compilador usam o formato
fragmentado e carregado sob demanda **`VRMETA2`** (`b"VRMETA2\0"`,
esquema **v51**, `CORE_METADATA_VERSION = 51` em
`crates/verum_types/src/core_metadata.rs` e `core_metadata_index.rs`).
Um cabeçalho de 64 bytes expõe um hash de conteúdo BLAKE3 O(1) seguido
por um diretório de metadados comprimido com zstd e fragmentos zstd por
módulo que são verificados contra seu resumo BLAKE3 por fragmento e
decodificados preguiçosamente no primeiro acesso. Caches de metadados
cuja versão de esquema não corresponda ao compilador consumidor são
rejeitados e devem ser regerados a partir do código-fonte.

O deslocamento de string zero sempre identifica a string vazia. Nomes
não vazios possuem deslocamentos distintos; o cabeçalho do módulo
identifica seu nome por meio de `module_name_offset`. As entradas de
string possuem deslocamentos de bytes únicos e contíguos. O carregamento
rejeita tabelas com uma entrada de string vazia ausente, strings
duplicadas ou deslocamentos inconsistentes, em vez de adivinhar qual
declaração um deslocamento pretendia nomear. Reconstrua os arquivos
afetados a partir do código-fonte com a cadeia de ferramentas atual;
alterar o cabeçalho de versão não pode reparar identidades ambíguas.

Desde o VBC 2.25, descritores de campos carregam a visibilidade
declarada completa, incluindo restrições a um escopo de cog ou módulo.
Módulos anteriores ao VBC 2.25 são decodificados sem essa política de
declaração; uma política ausente permanece desconhecida porque o
sinalizador de visibilidade mais antigo e grosseiro não consegue
reconstruí-la. Passar por uma verificação de compatibilidade de formato,
portanto, não estabelece a política de acesso a campos necessária pelo
compilador.

Se o compilador relatar visibilidade arquivada ou de declaração
desconhecida e pedir para reconstruir o cog declarante, reconstrua esse
cog a partir do código-fonte com a cadeia de ferramentas atual usando
[`verum cog precompile`](/pt-br/docs/reference/cli-commands#verum-cog-precompile).
A reconstrução preserva as políticas das declarações-fonte no novo
arquivo; alterar o cabeçalho de versão de um arquivo não fornece os
metadados ausentes.

### Declarações chamáveis e ambientes {#callable-declarations-and-environments}

Os metadados de origem distinguem o requisito chamável `F: fn(A) -> B`
da equação exata de tipo `where F = fn(A) -> B`. Um requisito chamável
verifica se um argumento satisfaz o contrato de chamada declarado; ele não
substitui a identidade desse argumento pela assinatura. O VBC preserva
essa distinção nas declarações retidas de função, tipo e implementação
(introduzido no VBC 2.64 e mantido no 2.155). Portadores mais antigos que
não conseguem estabelecer a distinção são rejeitados; declarações não
relacionadas e inequívocas não exigem essa representação mais recente de
origem.

A criação de closures carrega seus tipos de captura declarados,
argumentos de tipo léxicos e um contrato explícito de posse de ambiente
(adicionado no VBC 2.63). Uma assinatura de função por si só não
estabelece quem possui suas capturas. O interpretador copia capturas
imutáveis por meio da transação compartilhada de cópia tipada e retém o
ambiente resultante entre cópias chamáveis; o proprietário final destrói
suas capturas. Evidências ausentes, inconsistentes ou sem suporte
resultam em recusa. Consulte
[closures](/pt-br/docs/language/functions#closures) para os limites
nativos e de captura mutável.

### Tipos de função polimórficos com escopo {#scoped-polymorphic-function-types}

Parâmetros de tipo de posto 2 têm escopo léxico explícito. Sob um
vinculador que introduz `N` parâmetros, IDs abaixo de `N` referem-se a
parâmetros locais; o ID `N + k` refere-se ao parâmetro `k` do escopo
envolvente. Vinculadores aninhados aplicam a mesma regra. A substituição
preserva parâmetros quantificados localmente e desloca parâmetros livres
ao atravessar um vinculador, para que um tipo externo não possa capturar
um tipo local.

Desde o VBC 2.35, a etiqueta de tipo `0x0C` codifica essa representação
tanto em assinaturas de módulo quanto em operandos de instrução. As
etiquetas anteriores de posto 2, `0x09` em tabelas de módulo e `0x08` em
instruções, são rejeitadas porque não distinguiam esses escopos.
Alterar um cabeçalho não pode reparar a distinção ausente: reconstrua os
artefatos do cog e da biblioteca padrão a partir do código-fonte com o
compilador correspondente. Outras codificações legadas de tipo com
suporte retêm seu significado.

Portadores JSON de tipo usam `ScopedRank2Function`; o nome antigo
`Rank2Function` é rejeitado. Codificações binárias serde sem versão não
conseguem distinguir os dois significados e são recusadas para tipos de
posto 2. Ferramentas binárias devem usar o codec VBC versionado. Selos de
assinatura de uso de origem também usam essa codificação canônica de
tipo e um domínio de hash dedicado; um selo anterior não pode autorizar
semântica de escopo alterada.

### Presença de corpo no código-fonte {#source-body-presence}

Desde o VBC 2.24, descritores de função usam o bit de sinalizador 3 para
registrar se a declaração no código-fonte possui um corpo. Um bloco
vazio conta como um corpo; uma declaração antecipada não. Descritores
sintéticos e módulos de versões de formato mais antigas não estabelecem
esse fato. Leitores não o inferem a partir de bytecode não vazio: uma
declaração antecipada pode conter uma instrução de retorno gerada.

O carregamento de arquivo preserva essa informação para seleção de métodos
numéricos. Ele identifica um corpo declarado no código-fonte, sem
estabelecer seu armazenamento de retorno, comportamento de posse ou
correção. Consulte
[despacho de métodos numéricos](/pt-br/docs/stdlib/base#method-dispatch-surface).

## Limite de confiança no carregamento de módulos {#module-load-trust-boundary}

Carregar um módulo `.vbc` atravessa um limite de confiança: os bytes
podem ter vindo do próprio compilador deste processo (confiável) ou do
disco, da rede ou de um arquivo de cog compartilhado (não confiável). O
tempo de execução expõe **dois níveis de carregamento** para que cada
ponto de chamada declare explicitamente sua suposição de confiança.

### Carregamento permissivo (fonte confiável) {#lenient-load-trusted-source}

O nível permissivo faz a decodificação estrutural + a verificação da flag
"interpretável?" da V-LLSI, e nada mais. Use-o quando o bytecode vier do
compilador que está em execução neste exato momento — por exemplo, após
`verum run` compilar um programa em processo e entregar o bytecode
recém-emitido diretamente ao interpretador. Executar o validador sobre
um bytecode cuja proveniência já é confiável seria trabalho desperdiçado.

### Carregamento validado (fonte não confiável) {#validated-load-untrusted-source}

O nível validado executa quatro passagens antes que o módulo tenha
permissão para executar:

1. **Decodificação estrutural** — a mesma do nível permissivo.
2. **Verificação de hash de conteúdo.** O cabeçalho carrega uma
   impressão digital BLAKE3 sobre os bytes após o cabeçalho. Em tempo de
   carregamento, o tempo de execução recalcula a impressão digital e
   rejeita qualquer incompatibilidade. Isso detecta adulteração de um
   único bit no artefato em disco. A verificação ocorre **antes da
   descompressão**, uma vez que o hash cobre os bytes brutos em
   trânsito — a adulteração é detectada sem pagar primeiro o custo da
   descompressão.
3. **Verificação de hash de dependências.** Uma impressão digital
   independente do grafo de dependências de distribuição de cogs (um
   BLAKE3 sobre os hashes de dependência concatenados). Permite que um
   cache de build, verificador de reprodutibilidade ou resolvedor de
   cogs compare as árvores de dependência de dois módulos em `O(1)` sem
   percorrer toda a tabela de dependências.
4. **Validação de bytecode por instrução.** Percorre o bytecode de cada
   função e rejeita:
   - Referências de função fora dos limites em `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Incompatibilidades de aridade de chamada** — a contagem de
     argumentos de cada ponto de chamada deve corresponder à contagem de
     parâmetros declarada do alvo.
   - Referências de registradores além do tamanho do arquivo de
     registradores declarado pela função.
   - Deslocamentos de desvio (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) que caem fora da região de bytecode da
     função, ou que pousam no meio de outra instrução dentro de seu
     fluxo de operandos.
   - Referências fora dos limites ao pool de constantes, à tabela de
     strings ou à tabela de tipos.
   - Falhas do decodificador no meio do fluxo (uma contagem de bytes de
     bytecode de função pequena demais para a sequência de instruções
     codificada).

Quando o validador encontra múltiplos defeitos, o diagnóstico é
renderizado como uma lista numerada — detalhamento forense completo em
vez de um resumo apenas com a contagem.

Use o nível validado sempre que o bytecode vier de qualquer lugar que
não seja o compilador neste processo: arquivos carregados do disco,
módulos obtidos de um registro de cogs, arquivos passados na linha de
comando, bytecode carregado pela rede ou módulos compartilhados via IPC.
O custo é `O(N)` em bytes totais (hash) + `O(M)` em contagem de
instruções, pago uma única vez no carregamento. A execução verifica cada
operando em relação à função ativa.

### Defesas na camada de codificação {#encoding-layer-defenses}

O carregamento validado em quatro passagens acima opera sobre bytes já
decodificados. Defesas adicionais residem uma camada abaixo — no próprio
decodificador de bytes e no leitor de arquivos:

#### Inteiros de comprimento variável de largura total {#full-width-variable-length-integers}

Um inteiro VBC sem sinal usa até dez bytes. Cada um dos nove primeiros
contribui com sete bits de carga útil. Se um décimo byte estiver
presente, seus únicos valores legais são `0x00` e `0x01`. Uma carga
útil maior excederia 64 bits, e um bit de continuação exigiria um décimo
primeiro byte. Nove bytes `0xff` seguidos por `0x01` codificam `u64::MAX`.
Os mesmos bytes codificam `i64::MIN` quando a instrução exige um inteiro
com sinal em ZigZag.

O leitor de arquivos e o interpretador impõem essa regra de largura.
Valores curtos ainda podem ter codificações mais longas (por exemplo,
tanto `00` quanto `80 00` decodificam para zero). Sistemas que precisam
de uma representação única em bytes devem usar a forma mais curta do
codificador.

#### Proteções de alocação contra tamanhos hostis {#hostile-size-allocation-guards}

Tratadores de despacho do interpretador que constroem um `Layout` de
alocação a partir de operandos de bytecode (`CbgrAlloc` em
`ffi_extended.rs`; `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free` em
`gpu.rs`) lidam com tamanhos hostis próximos de `isize::MAX` sem entrar
em pânico nem rebaixar silenciosamente para um layout menor:

- **Caminhos de alocação** retornam um ponteiro nulo em caso de falha de
  layout (o contrato padrão de falha de alocação).
- **Caminhos de desalocação** recusam chamar `dealloc` com um layout
  incompatível, recorrendo com segurança a um fallback caso a
  reconstrução do layout falhe.

#### Limites de amplificação de memória em arquivos {#archive-memory-amplification-bounds}

Um arquivo `.vbca` compilado em disco é um diretório de entradas de
módulo; o cabeçalho carrega `module_count`, e cada entrada de índice
declara `name_len`, `dep_count` e `data_size`. Sem limites, esses
tamanhos controlados por um atacante poderiam transformar um cabeçalho
hostil de 32 bytes em uma solicitação de alocação de múltiplos terabytes
antes que a carga útil seja lida.

[`verum cog precompile`](/pt-br/docs/reference/cli-commands#verum-cog-precompile)
produz arquivos `.vbca` compilados.
[`verum package publish`](/pt-br/docs/tooling/cog-packages#source-archive)
envia tarballs de código-fonte comprimidos usando um formato de
publicação separado.

O desserializador impõe limites superiores arquiteturais **antes de
qualquer alocação** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — arquivos que excedam essa
  contagem de módulos, incluindo um cabeçalho que alegue `u32::MAX`, são
  rejeitados no portão do cabeçalho.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — nomes de módulo são caminhos
  separados por pontos; 16 KB comportam cerca de 1 000 segmentos.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — rejeita contagens implausíveis
  de dependências por módulo.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — bytecode de módulo único acima
  de 1 GB é recusado.

Cada erro de rejeição nomeia o campo infrator para triagem imediata.

#### Limites de amplificação de memória em tabelas de módulo {#module-table-memory-amplification-bounds}

O desserializador por módulo impõe a mesma classe de defesa uma camada
abaixo (`crates/verum_vbc/src/deserialize.rs`): um cabeçalho de módulo
declara quatro campos `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count` e
`specialization_table_count` — cada um limitado a **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`) antes que qualquer buffer de tabela seja
alocado. Violações retornam um erro tipado
`TableTooLarge { field, count, max }`.

#### Limites de amplificação de memória em nível de descritor {#descriptor-level-memory-amplification-bounds}

Cada descritor de tipo, função e especialização carrega contagens
codificadas em varint que são limitadas antes que qualquer coleção por
descritor seja alocada:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — corresponde ao teto de
  recursão do front-end.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Contagens aninhadas por parâmetro, por variante e por type-ref carregam
limites mais estritos:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — restrições de protocolo
  em um parâmetro de tipo (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — campos de struct por
  variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — aridade de instanciação
  genérica (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — contagem de parâmetros
  de assinatura de tipo de função.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — lista de contextos de
  tipo de função (`using [Logger, Database, …]`).

#### Limites de seção de bytecode {#bytecode-section-bounds}

Seções de bytecode comprimido limitam `uncompressed_size` antes da
alocação para descompressão:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — rejeita cabeçalhos de
  comprimento inflado antes de reservar buffers de descompressão.

Seções de bytecode de tamanho zero são rejeitadas na entrada e a
aritmética de deslocamento de seção usa adição verificada em toda parte.

### Superfície de implementação (Rust) {#implementation-surface-rust}

O limite de confiança é exposto na crate `verum_vbc` como pares
permissivo/validado (`deserialize_module` /
`deserialize_module_validated` e `Interpreter::try_new` /
`try_new_validated`), enquanto `VbcArchive::load_module` chama
incondicionalmente `deserialize_archive_member_validated`. Uma falha de
validação emerge como
`InterpreterError::ValidationFailed { module_name, reason }`, onde
`reason` carrega a lista renderizada de defeitos.

### Validação em tempo de geração de código {#codegen-time-validation}

Além da validação em tempo de carregamento, o pipeline de geração de
código executa o mesmo validador estrutural sobre todo módulo
recém-construído antes de retorná-lo ao chamador. A chave é
`CodegenConfig.validate`, com padrão `true` para que builds de produção
sempre tenham a rede de segurança:

| Campo | Padrão | O que faz |
|-------|--------|-----------|
| `validate` | `true` | Após `build_module()` construir o `VbcModule` final a partir do estado acumulado de geração de código, `finalize_module` chama `validate::validate_module(&module)` (modo estrito). Falhas do validador emergem como `CodegenError::internal` com o nome do módulo e o diagnóstico subjacente incorporados na mensagem. |

Desative via `config.validate = false` somente quando o chamador já
tiver validado a montante (por exemplo, uma recompilação incremental
reutilizando um módulo previamente validado). O validador executa em
`O(module-size)`.

## Interpretador {#interpreter}

O interpretador de bytecode (`verum_vbc::interpreter`) despacha por meio
de uma tabela dividida em **89 arquivos de tratadores** sob
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75
arquivos de nível superior, incluindo `mod.rs`, mais 14 aninhados em
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/` e
`scalar_run/`), agrupados por família:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / verificações de
  nível e `CbgrExtended` (`0x78`).
- `cubical.rs` — sub-ops `0xDE` (apagados na geração de código AOT;
  executados diretamente no interpretador / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — sub-opcodes `0xF0–0xF3` de temporização,
  SO/runtime, Mach VM e sincronização.
- `tensor_extended.rs` — sub-opcodes unificados de tensor `0xFC`
  (`TensorSubOpcode` e `TensorExtSubOpcode`).
- `ml_extended.rs` — sub-opcodes de ML `0xFD`.
- `gpu.rs` — despacho de GPU `0xF8–0xFB` (executado por meio de um
  simulador de CPU no interpretador).
- `method_dispatch.rs` + `object_dispatch.rs` — resolução de métodos de
  protocolo e de objeto.
- `async_nursery.rs` + `async_runtime.rs` — concorrência estruturada
  `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — pilha de capacidades e contextos
  `0xB0–0xB7`.
- `meta.rs` — reflexão em tempo de compilação e citação `0xB8–0xBB`.
- Os demais tratadores por família cobrem aritmética inteira / de ponto
  flutuante / genérica, operações bit a bit, comparações, fluxo de
  controle, chamadas, cópia/retenção tipada, coleções
  (`list_storage.rs`, `deque_storage.rs`, `text_storage.rs`),
  iteradores, geradores, exceções, pontes de runtime para
  arquivo/rede/processo/stdio/env/path e SIMD.

O estado de execução reside em `interpreter::state` — um arquivo de
registradores, uma pilha de chamadas, o heap CBGR e a pilha de
contextos.

## Rebaixamento AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` percorre o VBC e emite LLVM IR
equivalente. O rebaixamento CBGR ciente de nível mapeia
`verum_vbc::types::CbgrTier` (`Tier0` / `Tier1` / `Tier2`) para
`RefTier` (`Tier0` / `Tier1` / `Tier2`) com base no opcode da
referência (`Ref` vs `RefChecked` vs `RefUnsafe`). Opcodes cúbicos são
rebaixados para identidade / passagem direta (apagamento de provas).

Ligações de chamadas de array retêm acesso genérico a elementos até que
o armazenamento físico seja estabelecido. O rebaixamento LLVM deriva
esse armazenamento a partir do produtor executável selecionado, não da
forma declarada do array ou da flag de corpo no código-fonte. Sua
análise limitada distingue resultados de lista e empacotados e recusa
casos sem suporte de parâmetros ou fluxo de controle; consulte
[armazenamento de resultados de chamada de array](/pt-br/docs/architecture/codegen#storage-of-array-call-results).

## Rebaixamento para GPU {#gpu-lowering}

Funções `@device(gpu)` são roteadas por `verum_codegen::mlir` em vez de
LLVM — operações `TensorExtended` (`0xFC`) como `BatchMatmul`, `Conv` e
`FlashAttention` são rebaixadas por meio de
`verum.tensor` → `linalg` → dialeto `gpu` → PTX / HSACO / SPIR-V /
Metal. Consulte **[geração de código → backend MLIR](/pt-br/docs/architecture/codegen#mlir-backend)**.

## Código portador de provas {#proof-carrying-code}

Quando `@verify(certified)` está definido, o VBC inclui certificados de
prova:

```
certificate:
  obligation:   hash da obrigação SMT
  proof_term:   prova serializada (o tamanho varia)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    identidade de compilação
```

Consumidores a jusante podem confiar no certificado e pular a
verificação, reverificar a prova offline via `verum_proof`, ou
reverificar com uma nova execução de resolvedor.

## Inspeção {#inspection}

Gere um despejo legível por humanos de VBC como parte de uma compilação:

```bash
verum build --emit-vbc
```

O despejo é gravado ao lado do arquivo de entrada como `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). Para detalhamento por fase,
adicione `--timings`.

## Veja também {#see-also}

- **[Pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)**
  — o VBC é emitido na Fase 5.
- **[Geração de código](/pt-br/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Níveis de tempo de execução](/pt-br/docs/architecture/runtime-tiers)** —
  interpretação Nível 0 vs AOT Nível 1.
- **[Internos do CBGR](/pt-br/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — os opcodes 0x70–0x77 (e referências tipadas 0x7A–0x7D) em detalhe.
