---
sidebar_position: 1
title: Instalação
description: "Verifique a disponibilidade de versões estáveis, instale uma compilação dev para Linux, macOS ou Windows ou compile o Verum a partir do código-fonte."
locale: "pt-br"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/pt-br/docs/getting-started/installation"
---

# Instalação {#installation}

O Verum é distribuído como um **único binário** — `verum` — que contém o
compilador, interpretador de bytecode, backend LLVM AOT, servidor LSP, Studio,
formatador e executor de testes.

## Downloads estáveis {#stable-downloads}

Ainda não há downloads verificados de uma versão estável listados aqui. Experimente uma [compilação dev](#quick-install-30-seconds) ou [compile a partir do código-fonte](#build-from-source).

## Baixe uma compilação de desenvolvimento {#quick-install-30-seconds}

Abra o [lançamento dev](https://github.com/verum-lang/verum/releases/tag/dev). Use a [tabela de plataformas](#supported-platforms) para encontrar o arquivo correspondente ao computador que executará o Verum. Baixe o arquivo e seu arquivo `.sha256` correspondente em uma pasta vazia. Mantenha ambos os nomes de arquivo inalterados.

Vá para as etapas de verificação para [Linux](#linux-x8664), [macOS](#macos-apple-silicon) ou [Windows](#windows-x64). As mesmas etapas funcionam para [downloads estáveis](#stable-downloads).

A compilação `dev` é agendada diariamente às 06:00 UTC e também pode ser disparada manualmente. Uma plataforma pode estar ausente caso sua compilação tenha falhado. Os arquivos mudam sob a mesma tag, portanto use uma [versão fixa](#versioned-releases-once-tagged) se precisar reproduzir a instalação.

:::tip{title="Verifique sua instalação em 30 segundos"}
Depois que `verum` for extraído ou compilado, execute estes três comandos para confirmar que seu toolchain, solucionador SMT embutido e interpretador estão prontos:

```bash
verum --version              # confirma a versão do binário ativo
verum doctor                 # verifica toolchain, arquivo da stdlib e integridade do ambiente
verum run --interp hello.vr  # executa um script mínimo (veja Olá Mundo)
```

Use `verum doctor --strict` em CI para falhar em avisos, ou `verum doctor --json` para saída legível por máquina.
:::

## Plataformas suportadas {#supported-platforms}

No Linux, execute `uname -m`. Escolha `x86_64` para x64 e `aarch64` para ARM64. No macOS, verifique o chip ou processador em **Sobre Este Mac**. No Windows, verifique **Tipo de sistema** em **Configurações → Sistema → Sobre**. Windows ARM64 é experimental.

| Plataforma | Target triple | Compilação dev |
|------------|---------------|----------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Diária |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Diária |
| macOS Apple Silicon | `aarch64-apple-darwin` | Diária |
| macOS Intel | `x86_64-apple-darwin` | Diária |
| Windows x64 | `x86_64-pc-windows-msvc` | Diária |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Experimental |
| Linux musl / outros | — | Compilar do código-fonte |

Qualquer alvo fora desta matriz exige uma [compilação a partir do código-fonte](#build-from-source).

### Ao que o próprio binário `verum` se vincula {#what-the-verum-binary-itself-links-against}

A **CLI `verum` do host e seu interpretador podem usar a libc e bibliotecas
básicas do sistema**. O requisito de implantação é que a ferramenta baixada
execute em uma instalação limpa do seu sistema operacional de destino
documentado, sem bibliotecas de terceiros instaladas separadamente. O contrato
estrito sem libc aplica-se aos [programas AOT gerados](#what-programs-compiled-by-verum-build-link-against).

O [fluxo de trabalho reutilizável de compilação de binários](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
usa alvos comuns de host Rust GNU/Linux e MSVC/Windows. Ele não estabelece uma
versão mínima universal da glibc nem prova portabilidade em sistemas limpos.
As dependências devem ser verificadas no artefato exato:

| Plataforma | Verificação de compatibilidade da CLI |
|------------|---------------------------------------|
| Linux | Compare o interpretador ELF, as bibliotecas `NEEDED` e as versões de símbolos (`readelf -l`, `readelf -d`, `readelf --version-info`) com a linha de base da distribuição suportada. |
| macOS | Verifique as importações de `otool -L` e o deployment target. Bibliotecas do sistema podem ser usadas; caminhos externos do Homebrew não podem ser exigidos em uma instalação limpa. |
| Windows | Verifique as importações PE (`dumpbin /imports`) contra a linha de base suportada do Windows. O uso de CRT é permitido para a CLI, mas a disponibilidade de cada componente de tempo de execução importado deve ser verificada. |

Achados de dependência específicos de cada lançamento pertencem ao
[relatório de inspeção de artefatos](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
que identifica os downloads inspecionados. Artefatos contínuos podem mudar;
verifique o binário exato que você pretende distribuir. Um executável empacotado
por si só não estabelece compatibilidade com um sistema operacional limpo.

Importações absolutas do Homebrew falham no requisito de macOS limpo. No Linux,
compare as versões de símbolos glibc exigidas e outras bibliotecas compartilhadas
com a distribuição de destino. No Windows, verifique a disponibilidade da CRT na
linha de base suportada; exigir a instalação separada de um pacote redistribuível
falha no requisito de implantação.

Compilações a partir do código-fonte exigem as ferramentas de host listadas
[abaixo](#build-from-source); essas ferramentas de compilação não são um
requisito em tempo de execução para o usuário final. A
[página de arquitetura](/pt-br/docs/architecture/no-libc-architecture) separa
as verificações de compatibilidade da CLI das verificações estritas de código
AOT gerado.

O backend SMT é empacotado dentro do binário e roteado via perfis de capacidade
([roteamento SMT](/pt-br/docs/verification/smt-routing)); nenhuma instalação
separada de solucionador é necessária para fluxos de trabalho padrão. Instale os
provadores externos selecionados ao executar `verum audit --external-prover-replay`.
Sua seleção padrão é Lean 4, Coq / Rocq e Isabelle/HOL. [Verificação por provadores externos](/pt-br/docs/architecture/external-prover-verification)

### Ao que os programas compilados por `verum build` se vinculam {#what-programs-compiled-by-verum-build-link-against}

Programas AOT gerados devem obedecer a estas fronteiras estritas de tempo de execução:

| Alvo | Fronteira de tempo de execução exigida | Ponto de entrada |
|------|----------------------------------------|------------------|
| Linux | Chamadas de sistema diretas ao kernel, sem libc | `_start` |
| macOS | `libSystem.B.dylib`; frameworks de GPU usados explicitamente adicionam dependências | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, sem MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Chamadas de sistema diretas ao kernel, sem libc | `_start` |
| Embarcado / bare-metal | Sem runtime de sistema operacional | Definido pela placa (`ENTRY` do script de ligação ou `[linker].entry_point`) |
| WASM-WASI | Importações do host WASI | `_start` |

`NoLibcConfig` descreve a configuração nativa do vinculador, mas alguns links
conduzidos por driver de compilador ainda podem usar bibliotecas padrão, e
caminhos de terminal retêm trabalho de migração específico por alvo. A impressão
numérica comum usa um formatador próprio e um escritor comum ciente do alvo;
verificações focadas em código gerado não certificam todo caminho de tempo de
execução nem todo binário publicado. Selecionar AOT ou `--static-link`, portanto,
não prova conformidade sem libc. Audite a saída real usando o
[procedimento de verificação](/pt-br/docs/architecture/no-libc-architecture#5-verification-procedure).
Uma afirmação de ELF estático exige inspecionar o ELF produzido, não extrapolar a
partir de um target triple ou de uma compilação bem-sucedida.

## Verifique e extraia o arquivo {#dev-builds-rolling-release}

Abra um terminal na pasta que contém os dois arquivos. Execute o bloco para o seu sistema. Ele verifica o SHA-256 e o nome do arquivo, extrai para uma nova pasta `verum-bin` e executa essa cópia diretamente. Isso evita testar acidentalmente uma cópia mais antiga no `PATH`.

Se a soma de verificação falhar, pare. Baixe ambos os arquivos novamente do mesmo lançamento. Uma soma de verificação correspondente verifica a integridade do arquivo. Ela não pode estabelecer quem publicou os arquivos.

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### Ative e atualize o Verum {#staying-current}

Para um arquivo estável, `--version` deve imprimir a tag sem o `v` inicial, por exemplo `verum X.Y.Z`. Para usar `verum` a partir de qualquer diretório, adicione o caminho absoluto de `verum-bin` ao `PATH` e abra um novo terminal.

Verifique `command -v verum` no Linux ou macOS, ou `Get-Command verum -All` no PowerShell. Se uma cópia diferente aparecer primeiro, corrija a ordem dos diretórios no `PATH` e execute `verum --version` novamente.

Para atualizar, repita as verificações em uma nova pasta e alterne o `PATH` depois que o novo executável funcionar.

## Compile a partir do código-fonte {#build-from-source}

Este caminho compila a cadeia de ferramentas por conta própria. Use-o para
plataformas fora da [matriz pré-compilada](#supported-platforms), para uma
referência fixa estável ou para contribuir com o compilador. O compilador Verum
é escrito na linguagem do host e usa recursos instáveis que exigem a cadeia de
ferramentas **nightly**. Após instalar os pré-requisitos do host abaixo,
`cargo build` gerencia a compilação do compilador e a preparação do LLVM. Essa
automação de compilação não implica que o executável resultante não tenha
dependências de bibliotecas compartilhadas.

### 1. Instale os pré-requisitos {#1-install-prerequisites}

A compilação do Verum precisa apenas de uma cadeia de ferramentas Rust e dos
itens essenciais padrão de compilação C/C++ — o `cargo build` obterá todo o
restante (incluindo a compilação do código-fonte do LLVM) automaticamente na
primeira vez.

| Ferramenta | Versão | Observações |
|------------|--------|-------------|
| **Rust nightly** | O canal exato fixado em [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | O `cargo` lê o arquivo da cadeia de ferramentas e baixa o nightly correto automaticamente na primeira compilação. |
| **Compilador C++** | clang 12+, gcc 9+ ou MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | recomendado (Make também funciona) | Compilações significativamente mais rápidas. |
| **Git** | 2.30+ | Usado para buscar submódulos e as dependências nativas clonadas automaticamente. |
| **Disco** | ~50 GB livres | A maior parte disso é estado transitório de compilação; a árvore final estabiliza em ~3 GB. |
| **RAM** | 16 GB recomendados | O pico da etapa de vinculação precisa de ~12–14 GB. |

#### Instalação por plataforma {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # Cadeia de ferramentas C/C++ da Apple
brew install cmake ninja git zstd
```

As Apple Command Line Tools fornecem `clang`, `make`, `ar`, etc.; o Homebrew
fornece o restante. O macOS já vem com `git` e `curl`.

**Windows:**

Compilações nativas com MSVC não são suportadas pelos scripts nativos de
compilação no repositório. Use **WSL2** com uma das receitas Linux acima
(recomendado) ou **MSYS2 / Git-Bash** com estes pacotes:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Se quiser evitar totalmente a compilação do LLVM em árvore no Windows, aponte
a compilação para uma árvore LLVM pré-compilada por meio da variável de
ambiente `VERUM_LLVM_DIR` (consulte [solução de problemas](#troubleshooting)).

#### Instale rustup + nightly {#install-rustup-nightly}

Se você ainda não tem o `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Assim que o `rustup` estiver instalado, o `cargo` lê `rust-toolchain.toml` da
raiz do repositório e baixa o canal nightly correto automaticamente na primeira
vez que você compilar — nenhuma etapa manual de `rustup default nightly` é
necessária. O arquivo da cadeia de ferramentas também fixa os componentes certos
(`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`) para que a integração com
editores funcione sem configuração extra.

### 2. Clone com submódulos {#2-clone-with-submodules}

O repositório traz fontes empacotadas de solucionadores SMT e algumas outras
dependências nativas como submódulos Git. Clone com `--recursive` para que eles
venham juntos:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Se você já clonou sem `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Compile e instale o compilador Verum {#3-build-install-the-verum-compiler}

Escolha qualquer um dos caminhos — ambos produzem o mesmo binário, diferindo
apenas se o `cargo` o coloca ou não no seu `$PATH` para você.

**Opção A — `cargo install` (recomendado):** coloca o binário em `~/.cargo/bin`
(que o `rustup` já adiciona ao seu `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` sobrescreve uma instalação anterior com o binário recém-compilado;
omita a flag se esta for sua primeira execução.

**Opção B — `cargo build` + instalação manual:** mantém o binário em
`target/release/` e permite copiá-lo para onde desejar.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Ou, variante sem sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # ou ~/.zshrc
```

Qualquer um dos caminhos faz o mesmo trabalho de ponta a ponta na primeira vez:

- os solucionadores SMT empacotados são compilados e vinculados estaticamente;
- a dependência nativa do LLVM é compilada e instalada em árvore
  automaticamente (~30–60 min em uma máquina de 4 núcleos, totalmente silenciosa
  exceto por linhas `warning:` do cargo);
- todo crate do workspace compila com o conjunto padrão completo de recursos
  (`default = ["runtime", "embedded-aot", "embedded-studio"]`, em que
  `runtime` habilita `parallel-compilation`, `incremental`, `profiling`,
  `verification`, `distributed-cache`, `redis-cache` e `ipfs`).

Todo recurso visível ao usuário — incluindo o motor SMT empacotado
(`verum_smt`), o backend de geração de código LLVM AOT embarcado
(`embedded-aot`) e o Verum Studio embarcado (`embedded-studio`) — está
ATIVADO por padrão. Omitir `embedded-aot` ou `embedded-studio` compila uma
CLI sem compilação AOT integrada ou sem o Studio, exigindo os binários
companheiros `verum-aot` / `verum-studio` caso você ainda precise desses
recursos.

Espere **10–25 minutos** para o próprio workspace Rust, além da compilação
única do LLVM. Compilações posteriores reutilizam dependências inalteradas.
Alterações no compilador ou na biblioteca padrão podem recompilar o arquivo
embutido da biblioteca padrão, portanto uma compilação incremental ainda pode
levar tempo considerável.

### 4. Verifique {#4-verify}

```bash
verum --version
verum info --all
```

Verifique se `verum info --all` imprime a versão vinculada do LLVM 23.1.8 e o
resumo dos componentes.

### Compilações com recursos Cargo personalizados {#custom-cargo-feature-builds}

`verum_cli` define `default = ["runtime", "embedded-aot", "embedded-studio"]`,
em que `runtime` habilita `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` e `ipfs`. O motor de
verificação formal (`verum_smt`) é uma dependência incondicional de
`verum_cli`, enquanto a geração de código LLVM AOT (`verum_codegen`,
`verum_llvm`, `verum_llvm_sys`, `verum_compiler/aot`) é opcional atrás de
`embedded-aot` e o Verum Studio (`verum_workbench`) é opcional atrás de
`embedded-studio`. Omitir `embedded-aot` ou `embedded-studio` compila uma CLI
sem compilação AOT integrada ou sem o Studio (exigindo os binários irmãos
`verum-aot` / `verum-studio` caso você utilize esses fluxos de trabalho).

Para omitir recursos opcionais de cache distribuído, Redis e IPFS mantendo a
geração de código AOT integrada e o Studio, passe `--no-default-features` e
habilite exatamente os recursos desejados:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Remova `embedded-aot` se você quiser intencionalmente uma CLI de host apenas
com interpretador e sem LLVM, ou mantenha `embedded-aot` e aponte
`VERUM_LLVM_DIR` para uma instalação pré-compilada do LLVM 23.1.8 para pular
a compilação do LLVM em árvore.

## Escolha um lançamento {#versioned-releases-once-tagged}

Abra os [lançamentos do Verum](https://github.com/verum-lang/verum/releases) e selecione uma versão fixa como `vX.Y.Z`. Tags com um sufixo como `-rc.1` identificam pré-lançamentos. A compilação `dev` muda ao longo do tempo. Para uma instalação reproduzível, registre a tag exata, o target triple e a soma de verificação do arquivo.

Quando o lançamento incluir `downloads.json`, verifique se `channel` é `stable` e se `tag` corresponde à versão selecionada. Em `downloads`, escolha a entrada para o seu sistema operacional e CPU. Uma entrada com `experimental: true` ainda possui suporte experimental, mesmo em um lançamento estável.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Baixe o arquivo indicado por `filename`. Compare seu SHA-256 com `sha256` ou `SHA256SUMS` antes de extraí-lo. `stdlib_sha256` identifica a biblioteca padrão embutida no executável. O relatório do pacote `<filename>.stdlib.json` registra as verificações do arquivo, a execução de script e o diagnóstico para um script inválido.

## Verifique a instalação {#verify-the-install}

Compare a versão agora no `PATH` com aquela que você verificou após a extração. `verum info --all` lista os componentes do compilador, os recursos e a versão vinculada do LLVM. Use `--features` ou `--llvm` com `verum info` para um relatório mais curto.

```bash
verum --version
verum info --all
```

### Verifique a saúde da instalação {#check-installation-health}

Execute `verum doctor` no diretório do projeto. Ele verifica a instalação, os caches, o armazenamento de conteúdo e a sintaxe de permissões. Ele lê `verum.lock` apenas no diretório atual. Sem esse arquivo, `project_lockfile` relata aprovação com uma nota informando que a verificação foi ignorada.

```bash
verum doctor
verum doctor --json --strict
```

Para CI, analise um objeto JSON por linha. Cada verificação tem `id`, `status` e
`summary`, e pode incluir `hint`. Um aviso como um arquivo de trava ilegível
normalmente deixa o código de saída em `0`. Com `--strict`, ele passa a ser `1`.
Uma verificação com falha retorna `2` em ambos os modos.

[Saúde e diagnósticos da CLI](/pt-br/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnostique a pilha de verificação {#diagnose-the-verification-stack}

Execute `verum smt-info` para inspecionar os motores, capacidades e estratégias
disponíveis. `verum smt-info --json` retorna um único objeto JSON. Verifique
`engines` e `capabilities` antes de investigar um recurso ausente. Este relatório
não verifica as provas de um projeto nem mostra suas configurações de timeout.

```bash
verum smt-info
verum smt-info --json
```

## Autocompletar de shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — instale uma vez em qualquer diretório no $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` aceita qualquer um entre `bash`, `zsh`, `fish`,
`powershell` e `elvish`. Execute `verum completions --help` para verificar
as opções suportadas pelo seu binário instalado.

## Compilação cruzada de programas Verum {#cross-compiling-verum-programs}

Em projetos, `--target`, `--target-cpu` e `--target-features` substituem de forma independente os campos correspondentes em `[llvm]`. A seção `[cross_compile]` não seleciona o destino, o sysroot nem o vinculador.

Use `--emit-obj` para examinar um objeto relocável antes da ligação. O exemplo para WASI termina com a geração do objeto. Para criar um módulo executável, faça a ligação separadamente com o código de inicialização adequado.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Um ELF estático sem sistema operacional exige um script de ligação e um arquivo objeto de inicialização específicos da placa. Consulte [Compilação cruzada](/pt-br/docs/tooling/build-system#cross-compilation).

## Manifesto do projeto (`verum.toml`) {#project-manifest-verum-toml}

Projetos usam um manifesto `verum.toml` (`Verum.toml` com inicial maiúscula
também é aceito em sistemas de arquivos que diferenciam maiúsculas e minúsculas).
A seção de nível superior é `[cog]`, não `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# example: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

Outras seções ativas incluem `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (incluindo `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` e `[debug]`. Apenas os campos que você sobrescreve
precisam estar presentes; os padrões já são integrados.

O parser do manifesto também aceita `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` e chaves prospectivas de `[build]` (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units`, `panic`), que são atualmente inertes na
geração de código — use `[profile.*]`, `[llvm].target_triple` (ou `--target` na
CLI) e `[linker].lto` para controles ativos de otimização, destino e LTO. Dentro
de `[build]`, `strict_codegen` e `windows_subsystem` estão conectados ativamente
ao pipeline de compilação.

Fixar uma versão específica da cadeia de ferramentas `verum` dentro de
`verum.toml` não é suportado — fixe o binário na camada de instalação.

## Integração com IDEs {#ide-integration}

### VS Code {#vs-code}

Instale [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) a partir do Marketplace ou execute o comando a seguir em um terminal. A extensão requer VS Code 1.150 ou posterior.

```bash
code --install-extension MaximSereda.verum-vscode
```

A extensão detecta automaticamente o `verum` no `$PATH` e inicia `verum lsp`
em qualquer arquivo `.vr`. Consulte **[Extensão para VS Code](/pt-br/docs/tooling/vscode-extension)**
para a lista completa de recursos, comandos, configuração e solução de
problemas.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

## Desinstalação {#uninstall}

Para uma instalação via arquivo compactado, remova o caminho para `verum-bin`
do `PATH`. Verifique se a pasta contém apenas os arquivos extraídos antes de
excluí-la. Para uma instalação via Cargo, use `cargo uninstall verum_cli`. Se
você copiou o binário manualmente, verifique o caminho dele e remova apenas
essa cópia.

O diretório de usuário `~/.verum/` permanece após a remoção do compilador.
Ele pode conter configurações, chaves de assinatura, estatísticas de verificação,
caches (incluindo executáveis de scripts compilados) e SDKs opcionais de código-fonte
da biblioteca padrão instalados com `verum stdlib install`. Guarde quaisquer
configurações ou chaves de que precisar antes de excluir esse diretório. Os
arquivos-fonte de projeto ficam em seus próprios diretórios.

## Solução de problemas {#troubleshooting}

### `404: Not Found` na URL do arquivo de lançamento {#404-not-found-on-the-release-archive-url}

Verifique a tag exata e o nome do arquivo na [página de lançamentos](https://github.com/verum-lang/verum/releases). Um arquivo pode estar ausente mesmo que a tag exista. Se a sua plataforma não estiver disponível, use uma [compilação a partir do código-fonte](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

O arquivo `rust-toolchain.toml` do repositório fixa o canal nightly e o `rustup`
tentará baixá-lo na primeira compilação. Se o download falhar:

* Confirme que o `rustup` está instalado (`rustup --version`).
* Confirme que o `rustup` consegue acessar `https://static.rust-lang.org`
  (atrito com proxy / firewall corporativo).
* Tente uma instalação manual: `rustup toolchain install nightly`.

### A compilação nativa falha no meio {#native-build-fails-partway-through}

O primeiro `cargo build` executa automaticamente uma compilação do LLVM em árvore.
Se ela falhar, geralmente indica um pré-requisito ausente, não um bug do Verum.
Falhas comuns e o que instalar:

* `cmake: command not found` — instale o CMake (3.20+) conforme a receita por
  plataforma na etapa 1.
* `ninja: command not found` — instale o Ninja (ou use `gmake` / `make`; o
  CMake fará fallback).
* `c++: command not found` / `error: invalid C++ compiler` — instale a cadeia de
  ferramentas C++ da plataforma (`build-essential` em derivados de Debian,
  `xcode-select --install` no macOS, `mingw-w64-x86_64-gcc` do MSYS2 no Windows).
* `No space left on device` — a compilação do LLVM precisa de ~50 GB de disco
  transitório; limpe `target/` e `llvm/build/` e libere espaço.
* A compilação morre durante a vinculação pelo OOM killer — defina
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (ou menor) antes de `cargo build` para limitar
  o uso de memória da etapa paralela de vinculação.

Se o LLVM concluiu a instalação mas a compilação ainda reclama:

```bash
ls llvm/install/bin/llvm-config   # deve existir
```

A ausência de `llvm-config` após a compilação automática significa que o script
encerrou antes da hora. Inspecione `llvm/build.log` para saber o motivo e execute
`cargo build` novamente depois de corrigir; a compilação retoma de onde parou.

### Apontando a compilação para um LLVM pré-compilado {#pointing-the-build-at-a-prebuilt-llvm}

Se você já tiver uma árvore LLVM 23.1.8 compatível com o Verum (correspondendo
à configuração de projeto / alvo / `MinSizeRel` de `llvm/llvm.toml`), pule a
compilação automática exportando `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Defina `VERUM_LLVM_DIR` como o caminho absoluto de instalação. Verifique se
`bin/llvm-config --version` nesse diretório relata exatamente `23.1.8`. Os
cabeçalhos, bibliotecas estáticas e ferramentas devem vir do mesmo lançamento.
Para um pipeline externo de bitcode, `VERUM_LLVM_BIN_DIR` pode selecionar um
diretório separado contendo os binários correspondentes `llvm-link`, `opt` e `llc`.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Este erro identifica uma dependência do executável de host baixado.
Inspecione esse artefato exato com `readelf --version-info` e `readelf -d`;
não há um mínimo universal de glibc estabelecido para todas as compilações
contínuas. Use uma compilação de host compatível ou
[compile a partir do código-fonte](#build-from-source) com a cadeia de
ferramentas do seu sistema. A matriz atual de lançamentos possui triples
GNU/Linux, não um artefato musl separado. Uma dependência de libc na CLI do host
é permitida; suas versões de símbolos devem corresponder à linha de base
anunciada do sistema operacional. Isso é separado do
[requisito estrito sem libc para programas AOT gerados](/pt-br/docs/architecture/no-libc-architecture).

### macOS: "não pode ser aberto porque o desenvolvedor não pôde ser verificado" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Mantenha o Gatekeeper ativado. Se o macOS não puder verificar o desenvolvedor, consulte as [orientações da Apple](https://support.apple.com/en-us/102445). Se não puder confirmar a origem, deixe o binário fechado e [compile a partir do código-fonte](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Teste o executável local com `./verum-bin/verum --version` ou `.\verum-bin\verum.exe --version` no PowerShell. Se isso funcionar, verifique seu [PATH](#staying-current).

### A verificação SMT atinge timeout {#smt-verification-times-out}

Aumente o timeout por obrigação no seu manifesto:

```toml
[verify]
solver_timeout_ms = 10000
```

passe um timeout maior pela CLI em segundos (`verum verify --timeout 180`,
padrão `120` s), ou anote uma única função com `timeout` (em milissegundos):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### O proxy corporativo bloqueia o download {#corporate-proxy-blocks-the-download}

O `curl` respeita `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

O mesmo vale para `cargo` / `rustup` — ambos respeitam a variável de ambiente
padrão `HTTPS_PROXY` ao buscar crates e cadeias de ferramentas.

## Próximos passos {#next-steps}

- **[Olá, Mundo](/pt-br/docs/getting-started/hello-world)** — escreva e
  execute seu primeiro programa.
- **[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)** —
  mapa de sintaxe lado a lado a partir de Rust, TypeScript, Go e C++ mais as
  cinco principais mudanças de paradigma.
- **[Tour pela Linguagem](/pt-br/docs/getting-started/tour)** — os principais
  recursos em contexto.
- **[Estrutura do Projeto](/pt-br/docs/getting-started/project-structure)** —
  `verum.toml`, módulos, pacotes cog e organização de workspaces.
- **[Referência da CLI](/pt-br/docs/reference/cli-commands)** — cada
  subcomando e flag real.
