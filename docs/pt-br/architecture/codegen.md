---
sidebar_position: 6
title: Geração de Código
description: "Documentação do Verum: Geração de Código."
locale: "pt-br"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/pt-br/docs/architecture/codegen"
---

# Geração de Código {#code-generation}

`verum_codegen` traduz bytecode VBC em código de máquina nativo por
meio de dois backends AOT: **LLVM** para compilação AOT em CPU
(Nível 1) e **MLIR** para o caminho de GPU (funções `@device(gpu)` e
kernels de tensores). Os dois **níveis de execução de produção** do
Verum são o interpretador VBC de Nível 0 e binários nativos compilados
AOT no Nível 1. Modos JIT experimentais (`CompilationMode::Jit` via
`ExecutionEngine` do LLVM e `CompilationMode::MlirJit` via
`ExecutionEngine` do MLIR) existem para desenvolvimento interativo e
*hot-reload*, não para distribuir executáveis de produção.

## Início rápido {#quick-start}

Execute um laço numérico puro que é rebaixado de forma idêntica a partir do VBC pelo interpretador de Nível 0 e pelo backend LLVM de Nível 1:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## Backend LLVM {#llvm-backend}

Localizado em `verum_codegen::llvm`. Organizado por responsabilidade:
rebaixamento de instruções (`instruction.rs` e `instruction/`), tradução
VBC (`vbc_lowering.rs`), vínculos intrínsecos pertencentes à emissão
(`native_intrinsic.rs`), auxiliares de IR em tempo de execução
(`runtime.rs`), trampolins de FFI (`ffi.rs`), mapeamento de intrínsecos
de tensores / SIMD (`tensor_ir.rs`, `simd.rs`), IR específico de
plataforma (`platform_ir.rs`), registro de syscalls
(`syscall_registry.rs`) e seleção por *target-triple*
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` percorre funções VBC e emite LLVM IR:

- **Valores** tornam-se registradores SSA.
- **Fluxo de controle** mapeia para blocos básicos LLVM + `br` / `br-cond`.
- **Chamadas de função** mapeiam para `call` / `invoke` (este último
  para contextos com propagação de exceções).
- **Verificações CBGR** são rebaixadas para uma sequência
  load-compare-branch contra `header.generation` em `[ptr - 24]` e, em
  seguida, otimizadas pelos passes do LLVM.
- **Opcodes cúbicos** são rebaixados para identidade / noop (apagamento
  de provas).

### Rebaixamento de intrínsecos VBC e módulos `.ll` do LLVM {#vbc-intrinsic-lowering-and-llvm-ll-modules}

O Verum impõe uma fronteira estrita de código-fonte em todos os níveis
de execução: **zero *shims* C/C++ escritos pelo projeto ou camadas
intermediárias em C compiladas** implementam primitivas da linguagem
Verum ou da biblioteca padrão.

- O registro de intrínsecos VBC (`crates/verum_vbc/src/intrinsics/`)
  detém a identidade canônica de cada primitiva.
- O interpretador de Nível 0 executa cada primitiva diretamente por
  meio de seu manipulador de despacho VBC.
- O backend LLVM de Nível 1 rebaixa cada operação VBC diretamente para
  instruções-alvo, LLVM IR construído programaticamente ou módulos
  intrínsecos em LLVM IR (`.ll`) embutidos.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) vincula cada identidade intrínseca
  canônica ao seu corpo nativo emitido, impondo correspondência exata
  de ABI de função LLVM e unicidade de proprietário único.

Rotinas complexas de baixo nível em tempo de execução que se beneficiam
de IR escrito manualmente vivem como módulos LLVM IR embutidos em
`crates/verum_codegen/src/llvm/` e são ligadas diretamente ao módulo
de rebaixamento:

| Módulo LLVM `.ll` | Finalidade | Módulo carregador |
|-------------------|------------|-------------------|
| `context_slots.ll` | Consulta de slots de contexto em tempo de execução VBC e vínculos de quadro (*frame*) | `platform_ir.rs` |
| `float_math.ll` | Intrínsecos matemáticos de ponto flutuante | `instruction/float_math.rs` |
| `x25519.ll` | Aritmética escalar de curva elíptica X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Cola de manipulador de observação de sinais do kernel Linux (syscalls diretas, contador atômico) | `linux_signal.rs` |
| `static_initialization.ll` | Coordenação de inicialização única (*once-initialisation*) para estáticos de módulo | `static_initialization.rs` |
| `recording_guards.ll` | Guardas de gravação de gradiente para diferenciação automática | `recording_guards.rs` |
| `dense_hessian.ll` | Auxiliares de diferenciação automática para Hessiana densa | `dense_hessian.rs` |
| `reverse_tape.ll` | Gravação de fita e reprodução VJP de diferenciação automática em modo reverso escalar | `dense_hessian.rs` |

Consulte **[Contratos de intrínsecos e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts)**
para a autoridade completa de despacho de intrínsecos, regras de
portador de referência retornada e contratos de buffer de bytes em FFI.

### Seleção por target-triple (contrato de compilação cruzada) {#target-triple-gating-cross-compilation-contract}

Toda decisão por plataforma na emissão de LLVM IR — números de syscall,
layout de `sockaddr`, nomes de funções errno, constantes de opções de
soquete, rebaixamento nativo de futex e pisos de plausibilidade de
ponteiros do heap — lê `module.get_triple()` (o **target** triple),
**nunca** diretivas `#[cfg(target_os = "...")]` do host de compilação.
Portões `cfg` do host são vinculados quando o próprio `verum_codegen` é
compilado e compilam cruzadamente de forma errônea e silenciosa (por
exemplo, emitindo chamadas `libSystem` do Darwin em um binário Linux ou
instruções `syscall` do Linux em um binário macOS).

A API canônica de inspeção reside em
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **Predicados de módulo LLVM** (leem `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex` e `heap_floor`.
- **Predicados de string de triple bruta** (para configuração de
  linker e driver pré-módulo): `triple_str_is_linux`,
  `triple_str_is_darwin`, `triple_str_is_windows`,
  `triple_str_is_freebsd`, `triple_str_is_bsd` e
  `triple_str_os_family`.

### Armazenamento de resultados de chamada de array {#storage-of-array-call-results}

Um tipo de resultado de tamanho fixo `[T; N]` especifica seu tipo de
elemento e comprimento. O valor retornado pode usar armazenamento em
lista ou armazenamento numérico empacotado, dependendo do produtor
selecionado. Tanto vínculos de chamada inferidos quanto explicitamente
tipados preservam essa distinção: a assinatura por si só não seleciona
uma carga empacotada nem copia o resultado para um buffer contíguo.

O rebaixamento nativo examina o corpo executável final selecionado para
a chamada. Ele pode acompanhar alocações retilíneas suportadas e
movimentações de valor até o registrador retornado, distinguindo
resultados em lista e empacotados mesmo quando duas funções têm
assinaturas de array idênticas. Indexação, atribuição indexada e
comprimento usam a mesma evidência de armazenamento. A flag de
corpo-fonte de uma declaração estabelece presença de corpo, não seu
layout físico de resultado.

Essa análise é conservadora. Produtores desconhecidos, resultados
encaminhados de outra chamada, caminhos de retorno mistos e propriedade
ambígua do corpo selecionado não fornecem prova de armazenamento.
Resultados de array empacotados ou desconhecidos em uma função com
acesso genérico a elemento ou comprimento e fluxo de controle não
suportado, incluindo desvios e laços, fazem a compilação nativa falhar.
Uma função que combina um parâmetro de array fixo, incluindo uma
referência a um, com acesso genérico a elemento ou comprimento também é
recusada até que o armazenamento de seu argumento seja estabelecido.
Essas recusas reportam `Unproven native array storage`; elas não podem
ser substituídas por um stub bem-sucedido de resultado zero.

A implementação reside em
`crates/verum_vbc/src/codegen/statements.rs` e
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Controles de código-fonte e bytecode decodificado cobrem vínculos de
resultado inferidos e explícitos de `Byte`, `UInt32` e `Float` tanto
para produtores de lista quanto empacotados, incluindo indexação,
mutação e comprimento. Verificações ordinárias do interpretador também
cobrem [conversão de endianidade](/pt-br/docs/stdlib/intrinsics#byte-conversion-limitations)
e uma [entrada de resposta conhecida de SHA-256](/pt-br/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Esses resultados não estabelecem conversões gerais de fronteira de
chamada nem um executável AOT implantado. Retornar um array empacotado
como uma lista extensível permanece uma
[conversão separada com seus próprios limites](/pt-br/docs/language/types#returning-an-array-as-a-list).

### Suporte de runtime {#runtime-support}

`runtime.rs` gera:
- Funções auxiliares de CBGR (caminho rápido codificado inline
  abertamente; caminho lento emitido como auxiliares IR no mesmo
  módulo).
- `Heap.new(value)` usa o alocador de heap. Seus auxiliares de
  alocação no SO são `verum_os_alloc` e `verum_os_free`. Ambos são
  emitidos por `platform_ir.rs` sobre `mmap` / `munmap` no Unix e
  `VirtualAlloc` / `VirtualFree` no Windows. Esses auxiliares
  implementam a fronteira de SO do alocador; eles não estabelecem o
  conjunto de dependências do executável completo — consulte
  **[arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)**.
- Primitivas de pilha de contextos (*push*, *pop*, consulta).
- Maquinaria de pânico e desenrolamento de pilha (*unwind*).

### Trampolins FFI {#ffi-trampolines}

`ffi.rs` emite trampolins para funções `extern "C"`:
- Empacotamento e conversão (*marshalling*) de argumentos (tipos Verum ↔ tipos C).
- Tratamento do valor de retorno.
- Conversão de exceções (errno C / códigos de retorno → `Result` Verum).
- Proteção CBGR de ponteiros de saída (envolvidos como `&unsafe T`).

### Tensores e SIMD {#tensor-and-simd}

`tensor_ir.rs` e `simd.rs` mapeiam opcodes de tensores e SIMD para
LLVM IR e intrínsecos de plataforma — SSE / AVX / AVX-512 em x86_64,
NEON em aarch64 e alternativas escalares em outros alvos. Operações de
tensores com forma-alvo fundida (*flash attention*, *layer norm*,
*RMS norm*, …) permanecem como uma única operação VBC até o fim para
que intrínsecos-alvo possam ser emitidos diretamente, em vez de
reconstruídos a partir de laços primitivos.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emite IR da linguagem de shading Metal para funções
`@kernel`.

### Assembly inline {#inline-assembly}

`asm.rs` rebaixa o atributo `@asm(...)` e chamadas de assembly inline do Verum
diretamente para assembly inline do LLVM para kernels e drivers, com modelos de
instrução específicos de alvo pareados com `@cfg(target_arch = ...)` e
`@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

O layout de campos de bits (*bitfield*) é tratado por `bitfield.rs`
para E/S mapeada em memória, em conjunto com `mmio.rs` e `interrupt.rs`.

## Backend MLIR {#mlir-backend}

Localizado em `verum_codegen::mlir`. Ele cuida do caminho de GPU
(funções `@device(gpu)` e kernels de tensores). O backend LLVM cuida
do AOT de CPU; o MLIR é responsável pela família de alvos de GPU.

Em compilações AOT de produção (`verum build`), o MLIR é executado
estritamente antecipadamente — kernels de GPU são compilados para sua
IR de destino (PTX, HSACO, SPIR-V ou Metal AIR) e embutidos no
executável final. O runtime localiza um kernel pelo ID e o lança sem
invocar o MLIR.

### Pilha de dialetos {#dialect-stack}

O VBC é rebaixado progressivamente através de uma escada fixa de
dialetos:

```mermaid
flowchart TD
    VBC[["Opcodes VBC TensorExtended / GPU"]]
    VT["verum.tensor<br/><i>personalizado · preserva a semântica Verum</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Passes em `passes/` conduzem cada etapa de rebaixamento. Dialetos
padrão (`arith`, `cf`, `math`, `memref`) cuidam da infraestrutura básica;
`verum.tensor` mantém informações de forma (*shape*) de alto nível
vivas por tempo suficiente para que passes de fusão sejam executados
antes de rebaixar para `linalg`.

### Mapeamento VBC → dialeto (selecionados) {#vbc-dialect-mapping-selected}

Todas as operações de tensores fluem pelo opcode primário
`TensorExtended` (`0xFC`), despachando em um segundo byte
`TensorSubOpcode` definido em `crates/verum_vbc/src/instruction.rs`.
Operações de extensão em `TensorExtSubOpcode` usam o byte de escape
reservado `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` em um envelope prefixado por
comprimento
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`,
mostrado abaixo pelo prefixo de opcode `0xFC 0xFF <ext_sub_op>`):

| Sub-opcode VBC (`TensorExtended`, `0xFC`) | Codificação | Op `verum.tensor` / MLIR | Rebaixamento de destino |
|-------------------------------------------|-------------|--------------------------|-------------------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | GEMM implícita |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | MMA / WMMA em lote |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | contração específica do alvo |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax online |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | personalizado | kernel fundido |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | personalizado | kernel fundido |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | personalizado | kernel fundido |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | intrínseco do fornecedor |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
permanece como uma única op `verum.tensor.flash_attention` até o
alvo — o rebaixamento emite intrínsecos do fornecedor diretamente, em
vez de reconstruir o padrão a partir de `linalg`.

### Alvos de GPU {#gpu-targets}

Quatro backends compartilham o pipeline MLIR. O mapeamento canônico é
o enum `GpuTarget` em `crates/verum_codegen/src/mlir/vbc_lowering.rs`
— cada linha abaixo é uma projeção direta dos acessores
`target_triple()` / `dialect()` / `memory_space()` desse enum:

| Alvo | Target triple MLIR        | Dialeto primário | Espaço de memória memref |
|------|---------------------------|------------------|--------------------------|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`           | 1 (global de dispositivo) |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`          | 1 (global de dispositivo) |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`          | 0 (compartilhado com host) |
| Metal (Apple)               | `air64-apple-macos`       | `metal`          | 0 (compartilhado com host) |

Duas partições naturais na superfície de `GpuTarget`:

* **Memória global de dispositivo** (`memory_space == 1`): CUDA + ROCm.
  Esses alvos carregam um espaço de endereçamento de dispositivo
  separado; atributos `memref` fixam alocações na memória global do
  dispositivo.
* **Memória compartilhada com host** (`memory_space == 0`): Vulkan +
  Metal. O espaço de endereçamento 0 é o padrão; o modelo compartilhado
  com host permite que CPU e GPU acessem a mesma alocação sem uma
  cópia explícita. Uma classificação incorreta nesse eixo compila
  erroneamente atributos `memref` de forma silenciosa — fixado pelo
  teste `meta_pin_gpu_target_round_trip_unique_and_classification` em
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Os tamanhos de bloco (*tile*) de matmul são selecionados durante o
rebaixamento de GPU no MLIR com base na capacidade detectada do
dispositivo, em vez de declarados estaticamente por alvo — os números
variam conforme a versão CUDA SM, variante ROCm CDNA, driver Vulkan e
família de GPU Metal, e não são enumeráveis como uma tabela de uma
linha por alvo.

### Compilação AOT {#aot-compilation}

`aot/` executa o pipeline completo de passes e emite um arquivo objeto
ligado juntamente com o código de host produzido pelo LLVM. Todo kernel
de GPU em um binário de produção Verum é produzido dessa forma —
durante `verum build`, nunca em tempo de execução. A saída é um binário
específico do alvo (PTX, HSACO, SPIR-V ou Metal AIR) embutido no
executável e carregado pelo runtime no primeiro lançamento do kernel.

### Cache {#caching}

Binários de kernel compilados são armazenados em cache com chave
`(vbc_fingerprint, target, opt_level)` para que uma recompilação
incremental toque apenas nos kernels cujo VBC realmente mudou. O custo
de compilação do kernel na primeira compilação é pago uma vez por
edição, não por execução do programa.

### Por que JIT não é um nível de execução de produção {#why-jit-is-not-a-production-execution-tier}

Os dois níveis de execução de **produção** do Verum são o interpretador
VBC de Nível 0 e o binário nativo compilado AOT no Nível 1. Modos JIT
experimentais existem no compilador — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) usando o
`ExecutionEngine` do LLVM, e `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) usando o `ExecutionEngine` do
MLIR — destinados a *hot-reload* interativo e desenvolvimento
incremental, *não* para distribuir código de produção.

A justificativa para manter o JIT fora da lista de níveis de produção:

* O interpretador de Nível 0 já inicia em milissegundos e lida com o
  conjunto completo de instruções VBC (incluindo opcodes cúbicos, HoTT
  e de diferenciação automática).
* O caminho AOT de Nível 1 produz código nativo com otimização
  completa do LLVM e latência zero de aquecimento.
* Promover o JIT a um terceiro nível de produção expandiria a matriz
  de verificação de backend (interpretador × JIT × AOT, cada um com
  seus próprios rebaixamentos de nível CBGR) sem atender a uma carga de
  trabalho de produção que os dois níveis existentes já não cubram.

Os pontos de entrada experimentais de JIT são alcançáveis apenas ao
selecionar explicitamente `CompilationMode::Jit` ou
`CompilationMode::MlirJit`; os fluxos canônicos `verum run` e
`verum build` são roteados respectivamente pelo interpretador de
Nível 0 e pelo backend AOT de Nível 1.

### Binários de GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` fornece utilitários de
inspeção e verificação MLIR (`GpuBinary`, `gpu_binaries`,
`outlined_modules`, `verify_emission`) sobre atributos `gpu.binary` e
`#gpu.object` emitidos pelo pipeline de rebaixamento de GPU,
verificando módulos de dispositivo extraídos (*outlined*) antes da
ligação nativa.

## Rebaixamento de diferenciação automática {#autodiff-lowering}

A diferenciação automática possui caminhos separados de compilador e
interpretador. A
[fase `@differentiable`](/pt-br/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
do compilador constrói declarações derivadas a partir da AST do
código-fonte. A gravação escalar no interpretador é implementada em
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
onde a aritmética executada contribui operações para uma fita de
gradientes (*gradient tape*).

Métodos numéricos de código-fonte selecionados usam chamadas ordinárias
do interpretador, preservando conexões de gradiente para os
[caminhos suportados de receptor e argumento escalar](/pt-br/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Isso é separado do rebaixamento de GPU no MLIR. AOT de CPU, gradientes
de tensores e diferenciação de kernels de GPU exigem sua própria
validação; os controles escalares do interpretador não estabelecem
fusão nem suporte nativo a gradientes.

## Ligação (linking) {#linking}

`link.rs` conduz o invólucro LLD em árvore (`verum_llvm_sys::lld`) e
define a configuração de ligação **sem libc** para cada plataforma. As
fronteiras de runtime AOT geradas exigidas são:

- **Linux**: `lld` (variante ELF). Sem libc, sem libm, sem libpthread
  — operações de runtime devem usar syscalls diretas.
- **macOS**: `lld` (variante Mach-O) ligando apenas `libSystem.B.dylib`,
  a fronteira de sistema suportada pela Apple.
- **Windows**: `lld-link` ligando apenas `ntdll.dll` + `kernel32.dll`
  — sem MSVC CRT, sem UCRT.
- **FreeBSD**: `lld` (variante ELF) com syscalls diretas.
- **Compilação cruzada**: toda decisão de geração de código por
  plataforma lê o **target** triple por meio de `target_triple.rs`,
  nunca o `#[cfg(target_os)]` do host — consulte
  [arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)
  para o que isso garante e o que ainda está em aberto. O `verum`
  **não** empacota sysroots nem cross-linkers; a ligação final precisa
  da cadeia de ferramentas (*toolchain*) do próprio alvo, instalada
  separadamente.

O fallback do driver do compilador ainda não habilita a configuração
completa sem libc por padrão. Algumas operações de runtime geradas
também mantêm chamadas à libc. Audite o executável AOT final; a
presença de `NoLibcConfig` não é prova de que toda ligação esteja em
conformidade. A CLI/interpretador do host pode usar a libc sob seu
requisito separado de compatibilidade com alvo limpo.

Opções de LTO:
- `thin` (padrão): rápida, boa expansão inline.
- `full`: mais lenta, otimização máxima entre módulos.

Consulte **[arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)**
para o conjunto completo de regras e o procedimento de auditoria de
ligação por plataforma (`readelf` / `otool` / `dumpbin`).

## Informações de depuração {#debug-information}

- **DWARF** em Linux / macOS.
- **PDB** no Windows.
- Depuração em nível de código-fonte: variáveis, tipos, expressões.
- **Consciência de cabeçalho CBGR**: depuradores podem formatar de
  forma legível (*pretty-print*) a geração e a época.

## Layout de artefatos {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (executável nativo compilado)
├── release/
│   └── <name>         (executável nativo otimizado)
└── cog-vbca/
    └── <name>.vbca    (arquivo cog pré-compilado de `verum cog precompile`)
```

O disassembly textual de VBC (`<input>.vbc.txt`) é opcional via
`verum build --emit-vbc`, em vez de ser emitido incondicionalmente em
toda compilação. Arquivos cog pré-compilados (`.vbca`) empacotam
bytecode VBC e metadados para reutilização entre módulos.

## Veja também {#see-also}

- **[Contratos de intrínsecos e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts)**
  — autoridade de despacho de intrínsecos VBC, rebaixamento zero-C-shim
  e contratos de ABI.
- **[Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — a entrada
  para a geração de código.
- **[Níveis de execução](/pt-br/docs/architecture/runtime-tiers)** —
  quando cada backend é executado.
- **[Arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)** —
  fronteiras de SO em AOT e auditoria de ligação.
- **[Linguagem → FFI](/pt-br/docs/language/ffi)** — fronteira de FFI
  voltada ao usuário.
