---
sidebar_position: 1
title: Como Contribuir
description: Como propor mudanças, abrir issues e enviar pull requests.
locale: "pt-br"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/pt-br/docs/community/contributing"
---

# Como contribuir para o Verum {#contributing-to-verum}

Obrigado pelo interesse em ajudar. O projeto Verum cresce por meio de
contribuições de todos os tamanhos — correções na documentação, relatos
de bugs, testes de conformidade, implementações no compilador e na
biblioteca padrão, além de protótipos de pesquisa.

## Por onde começar {#where-to-start}

### Usando o Verum e encontrou um bug {#using-verum-and-found-a-bug}

Abra uma issue no repositório do projeto contendo:

- A saída de `verum --version`.
- Um reprodutor mínimo (com menos de 20 linhas, se possível).
- O comportamento esperado versus o que realmente aconteceu.
- Comando de build, sistema operacional e arquitetura de CPU.

**Se o próprio compilador travou (panic ou `segmentation fault`),**
a toolchain já gravou um relatório estruturado em
`~/.verum/crashes/`. Anexe-o com:

```bash
verum diagnose bundle --scrub-paths     # safe-to-share tar.gz
# or, if `gh` CLI is configured:
verum diagnose submit --dry-run         # preview, then drop --dry-run
```

O relatório contém a fase em que o compilador se encontrava, um
backtrace, o comando exato e um ambiente filtrado (variáveis de
ambiente com aparência de segredos são ocultadas automaticamente;
`--scrub-paths` também substitui `$HOME` por `~` e o nome de usuário
por `<user>`). Consulte
**[Ferramentas → Diagnóstico de falhas](/pt-br/docs/tooling/diagnostics)**
para ver o fluxo completo.

### Quer sugerir um recurso {#want-to-suggest-a-feature}

Adições pequenas: abra uma issue descrevendo o caso de uso.

Qualquer alteração que toque a superfície da linguagem, o sistema de
tipos, o modelo de verificação ou a ABI da biblioteca padrão: **proponha
uma RFC** primeiro, como uma issue de design ou pull request descrevendo
a motivação, o impacto na gramática, as regras do sistema de tipos e as
alternativas.

As RFCs passam por um **período de comentários de duas semanas** antes da
integração (merge). Propostas maiores (mudanças no sistema de tipos ou no
modelo de verificação) podem levar mais tempo.

### Quer implementar algo {#want-to-implement-something}

1. **Consulte o [rastreador de issues](https://github.com/verum-lang/verum/issues)** para verificar trabalhos em andamento e discutir prioridades com os mantenedores.
2. **Reivindique a tarefa na issue** antes de começar — isso evita trabalho duplicado.
3. **Abra um PR em rascunho cedo** — marque "WIP" no título, envie o
   trabalho inicial e obtenha feedback antes do refinamento final.
4. **Testes + documentação** são obrigatórios para qualquer mudança não trivial.

## Configuração do ambiente de desenvolvimento {#development-setup}

Pré-requisitos:

- **Toolchain Rust**: fixada por `rust-toolchain.toml` (edição Rust 2024; o `rustup` instala automaticamente o canal nightly fixado quando você executa `cargo`).
- **LLVM 23.1.8**: compilado localmente em `llvm/install/` via `./llvm/build.sh` (`verum_llvm_sys` e `verum_codegen` vinculam-se a ele).
- O build padrão compila o Z3 5.5.0 a partir de `vendor/z3`. O backend opcional cvc5 utiliza o cvc5 1.5.0.
- **Sistema operacional hospedeiro**: macOS ou Linux nativamente; Windows tem suporte via MSVC ou WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Optional: if working on the cvc5 backend, also initialize its submodule:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # builds local LLVM 23.1.8 under llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Para manter os fontes do LLVM, os arquivos de build e a instalação fora do repositório, defina `VERUM_LLVM_BUILD_ROOT` como um diretório absoluto antes de executar o build. Use um diretório limpo ao alterar a versão do SDK.

### Trabalhando no compilador {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

As crates principais incluem `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`,
e `verum_workbench`.

Consulte [Arquitetura → Mapa de crates](/pt-br/docs/architecture/crate-map) para ver o
mapa completo do workspace e as responsabilidades de cada crate.

### Trabalhando na biblioteca padrão e na suíte de conformidade {#working-on-the-stdlib-and-conformance-suite}

Os fontes da biblioteca padrão ficam em `core/` e suas suítes de
conformidade ficam em `core-tests/` e `vcs/specs/`:

```bash
# Validate core/ stdlib contracts from the compiler test suite
cargo test -p verum_compiler --test core_stdlib_validation_test

# Run the Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Trabalhando no site de documentação {#working-on-the-docs-site}

A documentação pública fica no repositório separado `website`, compilado
com **Omnitron Lumen** e **Prism** usando Node 24 e `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # Lumen dev server with live reload
pnpm check           # Lumen corpus, translation, and conformance gates
pnpm build           # Full verified production build
```

Consulte o `README.md` do repositório `website` para a configuração do
registro e os gates de verificação de lançamento.

## Padrões de código {#code-standards}

### Rust (código do compilador) {#rust-compiler-code}

- **Formatação**: `cargo fmt --all` antes de fazer commit.
- **Avisos e lints**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  e `cargo clippy --workspace --all-targets` devem permanecer limpos.
- **Testes**: coloque os testes em `tests/` (não em blocos `#[cfg(test)]` inline).
  Toda nova `pub fn` precisa de um comentário rustdoc.
- **Tipos semânticos**: use `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  nas fronteiras voltadas ao Verum em vez das coleções padrão brutas do Rust.
- **Travessia limitada**: não use bibliotecas de expansão de pilha nem
  aumente o tamanho da pilha de threads para contornar recursão profunda;
  utilize filas de trabalho explicitamente limitadas e operações
  estruturalmente limitadas.
- **Intrínsecos VBC**: implemente primitivas da linguagem e da
  biblioteca padrão como intrínsecos VBC rebaixados diretamente no
  interpretador e no backend nativo — nunca por meio de shims em C/C++
  escritos no projeto.
- **Política de panic**: crates de biblioteca **não devem** entrar em
  panic com entradas do usuário (propague `Result`). Crates binárias
  (`verum_cli`) podem relatar erros de sistema irrecuperáveis com uma
  mensagem clara.
- **Unsafe**: todo bloco `unsafe` deve conter um comentário `// SAFETY:`
  justificando o invariante.

### Verum (biblioteca padrão + testes) {#verum-stdlib-tests}

- **Gramática**: siga rigorosamente `grammar/verum.ebnf` (`type Name is ...`,
  `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)`,
  sem sintaxe de macros com `!` no estilo Rust).
- **`verum fmt`** antes de fazer commit.
- **`verum lint --deny-warnings`** deve passar sem falhas.
- **Tipos de refinamento** sempre que o invariante for essencial para a corretude.
- **Anotações de verificação**: perfis de projeto assumem por padrão `runtime`
  (`application` e `systems`) ou `formal` / `certified` (`research`),
  e `[verify].default_strategy` assume por padrão `"formal"`; anote
  funções críticas de segurança da stdlib explicitamente com `@verify(formal)`
  (ou superior).

### Mensagens de commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Tipos: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Exemplo:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Fluxo de pull request {#pull-request-flow}

1. Faça um fork do repositório.
2. Crie um branch: `feat/short-description` ou `fix/short-description`.
3. Envie cedo (push) e marque como rascunho (draft).
4. Atenda ao feedback da revisão em commits adicionais; permita que os
   revisores acompanhem a evolução.
5. Mantenha as mensagens de commit claras e autocontidas para o histórico
   de longo prazo do repositório.

**Não** faça force-push em branches de PR durante a revisão — isso perde
o contexto da discussão.

### Lista de verificação para revisão {#review-checklist}

Antes de solicitar revisão:

- [ ] `cargo fmt --all -- --check` limpo.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` limpo.
- [ ] `cargo clippy --workspace --all-targets` limpo.
- [ ] `cargo test --workspace --lib --bins` passa.
- [ ] `cd vcs && make test-l0 test-l1` passa para alterações na linguagem ou na biblioteca padrão.
- [ ] As mensagens de commit seguem o formato.
- [ ] Novos comportamentos têm testes.
- [ ] Mudanças em APIs públicas estão documentadas (rustdoc e documentação do site).

## Licenciamento {#licensing}

O Verum é código aberto (consulte o arquivo `LICENSE` do repositório e o
`Cargo.toml` do workspace para ver os termos das licenças MIT / Apache-2.0).
Ao enviar um PR, você certifica conformidade com o Developer Certificate
of Origin (DCO) e concorda em licenciar sua contribuição sob a licença do
projeto.

## Comunicação {#communication}

- **GitHub**: issues, pull requests e Discussions para perguntas abertas.
- **Zulip**: `verum-lang.zulipchat.com` para discussões técnicas do dia a dia e horários de atendimento.
- **Segurança**: relate vulnerabilidades em privado para `security@verum-lang.org` em vez de abrir uma issue pública.

## Compatibilidade retroativa {#backwards-compatibility}

### Antes da versão 1.0 {#before-1-0}

O Verum está em estágio pré-1.0. **Mudanças incompatíveis (breaking changes) acontecem.**
Buscamos minimizá-las e anunciá-las nas notas de lançamento; não se deve
contar com versionamento semântico (semver) durante o período pré-1.0.

### Após a versão 1.0 {#after-1-0}

Versionamento semântico (semver) estável. A série `1.x` não quebrará
contratos de API da `1.x-1` sem um caminho de descontinuação de pelo
menos uma versão minor.

## Processo de decisão da equipe principal {#core-team-decision-process}

- **Consenso tácito (lazy consensus)** para mudanças não controversas.
  Deixe o PR aberto por 48 horas; sem objeções → integração (merge).
- **Voto da maioria** entre os mantenedores principais para mudanças na
  linguagem ou na ABI da biblioteca padrão.
- **Aprovação de RFC** obrigatória para qualquer mudança que altere a
  gramática, o sistema de tipos, o modelo de verificação ou o conjunto de
  opcodes VBC.

## Expectativas {#expectations}

- **Responda às revisões**: em até uma semana caso a alteração esteja sob
  revisão ativa.
- **Acompanhe as issues que abrir**: feche as issues prontamente assim que
  forem resolvidas; atualize o status caso tenha seguido para outra tarefa.
- **Acolha novos participantes**: toda pessoa engenheira da Verum já foi
  uma contribuidora de primeira viagem.

## Reconhecimento {#recognition}

As contribuições ficam registradas no histórico de commits e nas notas
de lançamento. Contribuições notáveis — especialmente esforços
contínuos em módulos da biblioteca padrão ou na infraestrutura de
verificação — são reconhecidas nas postagens de lançamento do blog.

## Relacionados {#related}

- **[Código de conduta](/pt-br/docs/community/code-of-conduct)** — padrões
  que seguimos mutuamente.
- **[Arquitetura → mapa de crates](/pt-br/docs/architecture/crate-map)** —
  o que cada crate faz.
