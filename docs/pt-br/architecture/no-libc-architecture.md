---
sidebar_position: 7
title: "Sem libc — invariante arquitetural estrutural"
description: "Regra no nível de código-fonte sem camada intermediária em C/C++ em todos os níveis, ausência estrita de libc para programas AOT gerados, requisitos de portabilidade para a CLI hospedeira, verificações pendentes e verificação de artefatos."
locale: "pt-br"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/pt-br/docs/architecture/no-libc-architecture"
---

# Arquitetura sem libc {#no-libc-architecture}

**Status: duas fronteiras arquiteturais distintas se aplicam — uma regra no nível de
código-fonte sem camada intermediária em C/C++ em todos os níveis, e um contrato estrito de
dependência sem libc para programas AOT gerados. A CLI hospedeira possui um requisito
separado de compatibilidade de SO e empacotamento.**

## Início rápido {#quick-start}

Execute processamento puro de bytes em Verum rebaixado diretamente por intrínsecos VBC, sem *shims* em C/C++ escritos pelo projeto nem chamadas à libc:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Fronteira no nível de código-fonte (todos os níveis) {#source-level-boundary-all-tiers}

Primitivos da linguagem e da biblioteca padrão são implementados como **intrínsecos VBC**.
O registro de intrínsecos detém sua identidade; o interpretador (Nível 0) executa
sua operação VBC diretamente, e o backend nativo (Nível 1) rebaixa essa operação VBC
diretamente para instruções de máquina do alvo ou LLVM IR.

**Nenhuma camada intermediária em C/C++ escrita pelo projeto é permitida para implementar
operações do Verum em qualquer nível.** Compilar um shim em C/C++ para um arquivo-objeto ou
bitcode LLVM, embuti-lo em Rust ou vinculá-lo estaticamente é igualmente proibido.
Um executável estático sem importações dinâmicas da libc não é evidência de que essa
fronteira no código-fonte foi respeitada. Vinculações do compilador hospedeiro para LLVM, LLD
e TableGen, bem como linhas de base independentes de benchmark, são infraestrutura da cadeia
de ferramentas hospedeira e de medição — não implementações de operações do Verum. Veja
**[Contratos de Intrínsecos, Cópia de Valor e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts)**
para os contratos de despacho de intrínsecos VBC, referência retornada e buffer de bytes FFI.

## Fronteiras binárias e de tempo de execução {#binary-and-runtime-boundaries}

**Programas AOT** gerados pelo Verum (Nível 1), incluindo seu tempo de execução emitido,
bibliotecas e arquivos-objeto, devem obedecer à fronteira sem libc abaixo. No macOS,
a ABI suportada `libSystem.B.dylib` da Apple é a exceção documentada de plataforma.

A **CLI `verum` e o interpretador VBC** (Nível 0) podem usar a libc e outras bibliotecas
básicas do sistema. Eles devem executar em uma instalação limpa de cada SO alvo suportado
documentado, sem exigir bibliotecas de terceiros instaladas separadamente. Isso significa
definir e testar uma linha de base de SO, não presumir que toda biblioteca na máquina de
compilação exista nos sistemas dos usuários. Caminhos do Homebrew OpenSSL são um defeito de
empacotamento; o uso da libc pela ferramenta hospedeira não é uma violação de ausência de
libc em AOT.

Compilar o compilador exige adicionalmente a cadeia de ferramentas hospedeira documentada de
Rust/C++/LLVM. Pré-requisitos de compilação, dependências de implantação da CLI e
dependências de programas gerados são três verificações separadas. O download de um único
arquivo ou a execução bem-sucedida de `--version` no host de compilação não comprova
nenhuma delas para uma máquina alvo limpa.

Manipuladores do interpretador e rebaixamentos AOT devem implementar os mesmos contratos de
linguagem e de operação de plataforma. A permissão para usar bibliotecas básicas do SO no
Nível 0 não autoriza que chamadas à libc do host vazem para o código AOT gerado.

## 1. Estratégia de substituição por plataforma {#1-per-platform-replacement-strategy}

| Alvo AOT | Fronteira de tempo de execução gerado exigida |
|--------|---------------------------|
| Linux | Chamadas diretas de sistema do kernel: `syscall` em x86_64, `svc #0` em aarch64; sem glibc nem musl. |
| macOS | ABI suportada `libSystem.B.dylib` da Apple, incluindo seus pontos de entrada de SO e threading. |
| Windows | `kernel32.dll` + `ntdll.dll`; sem MSVC CRT nem UCRT. |
| FreeBSD | Chamadas diretas de sistema do kernel. |
| Embarcado | Recursos bare-metal; sem tempo de execução de SO. |

O macOS usa a ABI de biblioteca de sistema suportada em vez de depender de uma interface
instável de chamadas diretas de sistema. O Windows usa a fronteira declarada de DLLs.
Frameworks de GPU e bibliotecas externas solicitadas pela aplicação introduzem
dependências adicionais que devem ser divulgadas e auditadas separadamente.
Programas WASM-WASI utilizam as importações WASI de seu hospedeiro; trata-se de uma
fronteira de tempo de execução separada, não de uma alegação de executável nativo autônomo.

## 2. Por que isso importa {#2-why-this-matters}

O contrato AOT torna explícitos o acesso ao SO e as dependências de tempo de execução. No
Linux, cumpri-lo remove a dependência da versão da libc da distribuição; recursos do kernel
e a arquitetura alvo ainda restringem a compatibilidade. Ele também torna a implementação
do tempo de execução disponível para inspeção. Nem esse projeto nem a ausência de uma
biblioteca vinculada comprova segurança ou desempenho para um programa específico.

## 3. O que isso descarta {#3-what-this-rules-out}

Estes são requisitos para um tempo de execução AOT gerado conforme, não uma descrição de todo
caminho de implementação atual nem uma proibição à libc na CLI hospedeira:

- Operações de arquivo, rede, tempo e processo devem usar a fronteira do alvo acima.
  Invólucros da libc no Linux como `open`, `socket`, `clock_gettime` e `__errno_location`
  não devem substituir chamadas diretas de sistema.
- A alocação deve usar o alocador do Verum e primitivos de mapeamento do SO, em vez de
  `malloc`, `calloc`, `realloc` ou `free` de um tempo de execução C.
- Operações de bytes e strings devem usar implementações internas ou intrínsecos LLVM
  adequados. O LLVM pode rebaixar um intrínseco para uma chamada de biblioteca, portanto o
  objeto final e a vinculação ainda precisam de inspeção.
- Formatação e análise de números devem usar implementações internas em vez de
  `printf`, `snprintf`, `strtol` ou `strtod` da libc.
- Threading deve seguir a fronteira da plataforma. O Linux não deve depender de
  `pthread`; os pontos de entrada pthread do macOS fazem parte da fronteira permitida da
  libSystem. O Windows usa suas APIs de SO.
- Tratamento de erros deve seguir a ABI do alvo: por exemplo, resultados de chamadas de
  sistema no Linux carregam valores negativos de errno; o macOS pode usar `__error` da
  libSystem.

## 4. A disciplina da tripla de alvo {#4-the-target-triple-discipline}

Decisões por plataforma no código gerado — números de syscall, layouts de estrutura,
pontos de entrada de errno e convenções de chamada — devem ler a tripla do **alvo**.
Decisões de `#[cfg(target_os = "...")]` do host não podem substituir o alvo solicitado.

`crates/verum_codegen/src/llvm/target_triple.rs` fornece os predicados canônicos de
Linux / Darwin / Windows e arquitetura. Configuração de vinculação, pontos de entrada e
bibliotecas alvo devem concordar com esse mesmo alvo.

## 5. Procedimento de verificação {#5-verification-procedure}

Audite o download exato da CLI e o programa gerado exato segundo **critérios diferentes**.
Registre seu alvo, configuração de compilação e soma de verificação. Por exemplo:

```bash
# Linux: inspeciona sem executar o binário.
readelf -l ./verum          # interpretador do programa, se presente
readelf -d ./verum          # bibliotecas compartilhadas NEEDED, se presentes
readelf --version-info ./verum
nm -u ./verum               # símbolos indefinidos; inspecione também objetos emitidos

# Repita para o programa produzido por verum build.
readelf -l ./program
readelf -d ./program

# macOS: bibliotecas e frameworks importados.
otool -L ./verum
otool -L ./program

# Windows: DLLs importadas.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Para um **programa AOT Linux gerado**, rejeite glibc/musl e bibliotecas de tempo de execução
não intencionais. Uma alegação de **ELF totalmente estático** exige adicionalmente
verificar que não há interpretador de programa e nenhuma dependência de biblioteca dinâmica;
a vinculação estática por si só não exclui uma libc vinculada estaticamente. Inspecione
também os símbolos e as entradas de vinculação. Para programas gerados no macOS e Windows,
compare as importações com a fronteira da plataforma AOT e quaisquer bibliotecas de
recursos solicitadas explicitamente.

Para a **CLI hospedeira**, compare as importações e versões de símbolos com uma instalação
limpa de SO suportado e, em seguida, execute testes de compatibilidade nessa linha de base.
Requisitos de símbolos glibc no Linux são restrições de compatibilidade, não uma violação de
ausência de libc da CLI. OpenSSL, bibliotecas de tempo de execução C++ e componentes CRT do
Windows não devem ser presumidos como presentes em toda instalação; verifique a
disponibilidade na linha de base declarada e empacote ou remova dependências que estejam
ausentes. O teste rápido AOT sem libc não substitui esse teste em host limpo.

`scripts/ci/check_no_libc_link.sh` compila um
**programa de teste rápido AOT gerado** em um espaço de trabalho temporário único, ou
inspeciona um executável existente com `--artifact PATH`. O inspetor seleciona ELF,
Mach-O ou PE a partir do artefato, independentemente do host. Importações desconhecidas,
ferramentas ausentes, falhas de inspeção, saída malformada e formatos não suportados
produzem um resultado de insucesso. Controles de Linux não permitem tempo de execução
dinâmico nem carregador em espaço de usuário; controles de macOS permitem exatamente a
libSystem; controles de Windows permitem kernel32/ntdll e também inspecionam importações
adiadas. Bibliotecas explícitas de FFI ou capacidades da aplicação precisam de auditoria
separada.

Testes de regressão cobrem decisões de dependência e isolamento de teste rápido.
Verificações de artefatos reais de CLI hospedeira ELF, PE e Mach-O rejeitaram suas
dependências sob a política AOT; controles gerados para Darwin passaram. A inspeção de
dependências não executa o artefato. Essas verificações não estabelecem ausência de libc
estática, cobertura completa do tempo de execução nem execução em Linux/Windows. A
compatibilidade da CLI hospedeira permanece um requisito separado de lançamento.

## 6. Implementação e verificações pendentes {#6-implementation-and-remaining-checks}

A geração de código AOT no Linux elimina diversos vazamentos históricos de libc ao
rebaixar diretamente por meio de LLVM IR ciente do alvo e chamadas de sistema do Linux:

- **Errno e identidade de processo/thread**: o AOT no Linux evita `__errno_location`,
  `getpid` e `gettid` da glibc, derivando errno diretamente de retornos negativos de
  chamadas de sistema do Linux e emitindo `SYS_getpid` / `SYS_gettid` diretamente.
- **Primitivos matemáticos e de memória**: resto de ponto flutuante (`fmod`) e rotinas em
  bloco de memória/string (`memcpy`, `strlen`) utilizam rebaixamentos inline próprios ou
  intrínsecos LLVM seguros ao alvo em vez de importar símbolos da libc.
- **Disciplina da tripla de alvo**: decisões de rebaixamento por plataforma em todo o
  `verum_codegen` leem `module.get_triple()` via
  `crates/verum_codegen/src/llvm/target_triple.rs`, eliminando vazamentos de
  `#[cfg(target_os = "...")]` do host durante compilação cruzada.
- **Formatação numérica**: a impressão ordinária de inteiros e `Float` utiliza formatação
  própria e um escritor comum ciente do alvo. Verificações focadas no código gerado cobrem
  ordem mista de saída, valores `f64` finitos minúsculos e grandes, zero com sinal,
  escritas parciais e importações do alvo.

Essas verificações cobrem rebaixamento de código-fonte, execução LLVM/JIT e objetos
emitidos; a execução completa da CLI e a aceitação no sistema alvo permanecem separadas.

Os itens a seguir ainda exigem aceitação de AOT gerado:

| Superfície | Limitação atual |
|---------|--------------------|
| Formatação numérica | A impressão padrão de f64 e a conversão de float para texto utilizam o formatador próprio compartilhado. Precisão explícita, conversão somente em código-fonte e modos de apresentação restantes precisam de verificações semânticas separadas. Uma verificação de formatação bem-sucedida não certifica todos os caminhos de saída ou vinculação. |
| Fallback do vinculador | `NoLibcConfig::nostdlib_cc_driver_enabled` em `crates/verum_codegen/src/link.rs` tem padrão desativado (ativação optativa via `VERUM_NOSTDLIB_CC_DRIVER`). O fallback para o driver do compilador pode portanto adicionar bibliotecas padrão de tempo de execução aos programas gerados. Uma configuração sem libc existente no código-fonte não é evidência de que toda vinculação final a utilize. |

Os caminhos de terminal da biblioteca padrão (`core/term/raw/termios.vr` e
`core/term/event/source.vr`) não contêm declarações `@ffi("libc")`: o controle de terminal
no Linux utiliza chamadas diretas de sistema `ioctl` (`core.sys.linux.syscall`),
o macOS utiliza a fronteira documentada `libSystem` (`core.sys.darwin.libsystem`),
e a sondagem de prontidão passa por `core.sys.common` e `kernel32.dll` no Windows.

As superfícies hospedeiras abaixo possuem um **requisito separado de portabilidade**, não
uma proibição irrestrita de libc:

| Superfície hospedeira | O que deve ser verificado |
|--------------|----------------------|
| CLI distribuída | O fluxo de compilação testa rapidamente `--version` e verifica no executável empacotado dependências externas de Git/OpenSSL. Essa verificação não certifica versões de símbolos no Linux, disponibilidade de tempo de execução no Windows nem execução em um SO limpo. [Instalação](../getting-started/installation.md#what-the-verum-binary-itself-links-against) vincula a evidência de inspeção do artefato e explica as verificações de compatibilidade necessárias. |
| Rede do interpretador | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` utiliza `std::net` e operações de soquete da libc. Essas são escolhas permitidas de implementação hospedeira, sujeitas à linha de base de SO suportada e à paridade de API com AOT. |
| FFI do interpretador | `crates/verum_vbc/src/ffi/platform/linux.rs` utiliza funções de carregamento dinâmico e mapeamento da libc. Suas dependências hospedeiras e bibliotecas estrangeiras solicitadas explicitamente precisam de suas próprias verificações de implantação; elas não devem se tornar dependências implícitas do tempo de execução AOT. |

O rebaixamento de exceções no Linux agora utiliza intrínsecos LLVM SJLJ; o Darwin utiliza
`_setjmp` / `longjmp` da libSystem. Isso remove a antiga alegação de que o corpo em Linux
necessariamente chama a libc, mas o artefato resultante ainda precisa de suas próprias
verificações de vinculação e execução.

Um programa de teste rápido AOT bem-sucedido estabelece apenas a fronteira inspecionada
daquele programa. Outros caminhos emitidos ainda precisam de verificações de inspeção e
execução. A conformidade AOT completa sem libc permanece inacabada; a portabilidade da CLI
é validada separadamente.

## 7. Responsável e mecanismo {#7-owner-and-mechanism}

Os mantenedores de geração de código e tempo de execução são responsáveis pela fronteira
estrita do AOT gerado e pela invariante no nível de código-fonte sem camada intermediária
em C/C++. Os mantenedores do interpretador devem preservar a semântica da linguagem e das
operações de plataforma entre os níveis. Os mantenedores de lançamento são responsáveis pela
compatibilidade da CLI com uma linha de base limpa de SO suportado. As revisões devem
declarar qual artefato é afetado e aplicar suas verificações correspondentes; violações de
AOT e defeitos de empacotamento do host devem permanecer visíveis sem confundir os dois
requisitos.

## 8. Referências cruzadas {#8-cross-references}

- [Contratos de Intrínsecos, Cópia de Valor e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts) — autoridade de despacho de intrínsecos VBC, referências retornadas, cópia de valor, buffers de bytes FFI e rebaixamento multi-alvo
- [Stdlib → Intrínsecos](/pt-br/docs/stdlib/intrinsics) — superfície de intrínsecos VBC fornecida pelo compilador
- [Instalação e dependências do binário distribuído](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Arquitetura → Pipeline de compilação](./compilation-pipeline.md)
- [Arquitetura → Geração de código](./codegen.md)
- [Arquitetura → Níveis de execução](./runtime-tiers.md)
- [Verificação → Atestação de geração de código](../verification/codegen-attestation.md)
