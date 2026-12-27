---
sidebar_position: 6
title: REPL
description: Sessão de terminal interativa do Verum apoiada pelo verificador de tipos completo, biblioteca padrão, prelúdio de scripts e interpretador VBC.
locale: "pt-br"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/pt-br/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` oferece uma sessão de terminal interativa apoiada pelo
pipeline completo de compilação do Verum, biblioteca padrão embarcada,
prelúdio de scripts sob demanda e interpretador VBC (Verum Bytecode). Use
o [Studio](/pt-br/docs/tooling/studio) quando quiser um espaço de trabalho
gráfico com navegação de projeto, diagnósticos de editor e resultados
registrados.

## Início rápido {#quick-start}

Execute esta função autônoma em um arquivo ou cole `fib` diretamente em `verum repl`
para avaliar expressões interativas:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Inicialização {#launching}

```bash
verum repl
```

Digite expressões, vinculações ou declarações diretamente no prompt:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Expressões puras avaliam e exibem automaticamente seu valor. Chamadas de
saída explícitas (`print(...)`, `println(...)`) e instruções de fluxo de
controle executam sem impressão duplicada.

## Expressões, vinculações e redefinição {#expressions-bindings-and-redefinition}

- **Vinculações persistentes em tempo de execução**: vinculações `let`
  (`let x = ...`, `let mut count = 0`) persistem entre prompts para
  qualquer valor em tempo de execução (`List`, `Map`, `Text`, registros,
  closures e valores desempacotados com `?`) sem exigir anotações de
  tipo. Digitar novamente `let x = ...` sombreia a vinculação anterior
  de forma limpa.
- **Declarações redefiníveis**: itens de nível superior `fn`, `type`,
  `protocol`, `const`, `static`, `implement`, `context` e `mount`
  persistem entre prompts. Redefinir um `fn`, `type`, `protocol`,
  `const` ou `static` nomeado substitui a definição anterior de forma
  limpa em vez de produzir um erro de símbolo duplicado.
- **Entradas com falha não corrompem a sessão**: um erro de sintaxe, de
  tipo ou de tempo de execução reverte a célula que falhou preservando
  todas as vinculações e declarações válidas anteriores.
- **Prelúdio de scripts sob demanda**: auxiliares de script (`args`,
  `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`,
  `glob`, `Duration`, `Instant`, `Http1Client`) ficam disponíveis
  automaticamente sem instruções `mount` manuais.

## Edição interativa e entrada multilinhas {#interactive-editing-and-multi-line-input}

Em terminais Unix interativos, `verum repl` oferece edição de linha
integrada:

- **Edição de cursor e linha**: setas Esquerda/Direita, Home (`Ctrl-A`),
  End (`Ctrl-E`), Backspace, Delete, apagar até o fim (`Ctrl-K`), apagar
  até o início (`Ctrl-U`), apagar palavra (`Ctrl-W`), limpar tela
  (`Ctrl-L`) e cancelar linha (`Ctrl-C`).
- **Histórico persistente**: setas Cima/Baixo navegam pelo histórico de
  comandos salvo entre sessões em `~/.verum/repl_history`.
- **Autocompletar com Tab**: completa `:commands`, palavras-chave do
  Verum, nomes do prelúdio de scripts e vinculações ou declarações
  ativas na sessão.
- **Alternativa sem TTY**: quando a entrada padrão é redirecionada de um
  arquivo ou comando de shell, o REPL muda automaticamente para leitura
  de linha simples sem sequências de escape.

O prompt muda para `...` enquanto parênteses `()`, colchetes `[]` ou
chaves `{}` permanecerem abertos (ignorando delimitadores dentro de
literais de string e comentários). Use `:clear` ou `Ctrl-C` para
descartar um buffer multilinhas pendente.

## Comandos (`:`) {#commands}

| Comando | Ação |
| --- | --- |
| `:help`, `:h` | Exibe ajuda dos comandos e exemplos. |
| `:quit`, `:q`, `:exit` | Sai da sessão do REPL e salva o histórico. |
| `:type`, `:t <expr>` | Infere e exibe o tipo Verum de `<expr>` usando o verificador de tipos. |
| `:load`, `:l <file>` | Faz o parsing, valida e carrega declarações de um arquivo `.vr` na sessão. |
| `:time <expr>` | Avalia `<expr>` e relata as durações de compilação e execução. |
| `:bindings`, `:b` | Lista os `mount`s, declarações e vinculações `let` ativos na sessão. |
| `:history` | Imprime o histórico recente de comandos da sessão. |
| `:source` | Imprime o código-fonte montado da sessão. |
| `:status` | Exibe um resumo do pipeline e da sessão. |
| `:clear`, `:c` | Descarta o buffer multilinhas pendente. |
| `:reset`, `:r` | Limpa todas as vinculações, declarações e entradas pendentes da sessão. |

Uma avaliação bem-sucedida no REPL é evidência de execução em tempo de
execução, não uma prova formal. Use a [verificação via CLI](../verification/gradual-verification.md)
para verificar contratos de função formalmente.

## Opções da CLI e sobrescritas de recursos da linguagem {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Flag | Efeito |
| --- | --- |
| `--preload FILE` | Faz o parsing, valida e carrega declarações de `FILE` antes de exibir o primeiro prompt. |
| `--skip-verify` | Inicia a sessão no modo de verificação em tempo de execução em vez do modo de verificação automática, pulando a descarga de provas estáticas para iteração interativa mais rápida. |
| `--tier interpret\|aot\|check` | Sobrescreve `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Sobrescreve `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Sobrescreve `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Alterna a geração de código de GPU e a seleção de backend. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Alterna portões de recursos do sistema de tipos (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Sobrescreve restrições de segurança (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Desabilita avaliação em tempo de compilação ou expansão de `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Configura flags de integração DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Sobrescrita repetível no estilo de manifesto aplicada sobre flags de alto nível (por exemplo, `-Z types.universe_polymorphism=true` ou `-Z runtime.cbgr_mode=checked`). |

`verum repl` sintetiza um conjunto de recursos de linha de base do perfil
Application e aplica quaisquer flags de alto nível seguidas por
sobrescritas `-Z` (com `-Z` vencendo em caso de conflito).

## Pré-carregamento de arquivos {#preloading-files}

Carregue declarações antes do primeiro prompt com `--preload`, ou
dinamicamente dentro de uma sessão com `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Executando scripts fora do REPL {#running-scripts-outside-the-repl}

Para comandos de uma linha, pipelines via entrada padrão ou scripts em
arquivo sem entrar em uma sessão interativa, use `verum -e '<expr>'`,
`verum -`, `verum script.vr` ou `verum watch script.vr`. Consulte
[modo script](../getting-started/script-mode.md) e
[Sua Primeira Hora](../getting-started/first-hour.md).

## Veja também {#see-also}

- [Studio](./studio.md)
- [Referência da CLI](../reference/cli-commands.md)
- [Modo script](../getting-started/script-mode.md)
