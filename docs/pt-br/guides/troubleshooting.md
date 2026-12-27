---
sidebar_position: 4
title: Solução de problemas
description: Erros comuns e como resolvê-los.
locale: "pt-br"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/pt-br/docs/guides/troubleshooting"
---

# Solução de problemas {#troubleshooting}

Receitas curtas para falhas comuns. Para um código de diagnóstico
específico, execute `verum explain E####` (por exemplo, `verum explain E310`
ou `verum explain E0601`).

## Início rápido {#quick-start}

Mantenha as expressões `match` exaustivas sobre todas as variantes de um tipo
soma para que o compilador nunca emita `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Triagem rápida — do sintoma ao comando {#symptom-to-command}

| Sintoma | Primeiro comando a executar | O que ele informa |
|---|---|---|
| Erro de sintaxe, importação (`mount`) ou tipo | `verum check` | Diagnósticos rápidos do frontend sem geração de código nem vinculação |
| Código de erro desconhecido (`E####` / `W####`) | `verum explain E####` | Explicação da regra, reprodutor mínimo e padrão de correção |
| Falha de refinamento / `requires` / `ensures` | `verum verify` (ou `verum verify --dump-smt <DIR>`) | Exibe contraexemplos concretos do solucionador e, opcionalmente, salva consultas `.smt2` |
| Erro de escape `&checked T` (`E310`) ou verificação CBGR inesperada | `verum analyze --escape` | Relatório de análise de escape mostrando por que uma referência permaneceu no Nível 0 |
| Falha interna ou travamento do compilador | `verum diagnose show` | Inspeciona o pacote local de falha capturado e os rastros (*breadcrumbs*) |
| Problema de toolchain, vinculador ou ambiente de destino | `verum doctor` | Verifica a integridade da toolchain, alvos e caminhos de ambiente |

## Erros de compilação {#build-errors}

### Violação de refinamento ou de contrato {#refinement-or-contract-violation}

Quando `verum verify` detecta uma pós-condição violada ou uma obrigação de
refinamento descumprida, ele imprime um relatório de verificação por função
contendo a obrigação que falhou e um contraexemplo, em vez de um bloco de
erro de compilação no estilo do rustc. Veja
[ferramentas → LSP](/pt-br/docs/tooling/lsp#diagnostics) para um exemplo
capturado da saída de diagnóstico.

Para satisfazer uma pré-condição ou obrigação de refinamento em um ponto de
chamada:
1. Restrinja o valor com uma guarda antes de chamar (`if input != 0 { divide(10, input) }`), *ou*
2. Carregue o refinamento no parâmetro do chamador (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

A análise de escape não conseguiu provar que uma referência `&checked T`
permanece dentro do tempo de vida de seu alvo (ou detectou um empréstimo
conflitante ou uso após movimentação). Você pode:
1. Usar uma referência gerenciada `&T` e aceitar a verificação CBGR (o aviso
   `W1009` indica referências mantidas no Nível 0); *ou*
2. Reestruturar a chamada de modo que o alvo da referência seja
   comprovadamente local e não escape.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Adicione os ramos ausentes do `match`. O compilador informa quais padrões
não são cobertos pela expressão `match`.

### `[E200]` / `[E203]`: importação ou módulo não encontrado {#e200-e203-import-or-module-not-found}

Caminho `mount` digitado incorretamente, ou a dependência não está declarada
em `verum.toml`. Execute `verum check` — ele valida importações e resolução
de módulos antes da geração de código.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Está faltando um vinculador (*linker*) na sua plataforma. No Debian/Ubuntu:
`apt install build-essential`; no Arch: `pacman -S base-devel`; no macOS:
`xcode-select --install`.

## Problemas de verificação {#verification-issues}

### "O motor de verificação atingiu o tempo limite" {#the-verification-engine-timed-out}

Em `verum.toml`, `[verify].solver_timeout_ms` tem como padrão `10_000` ms
(10 s), com multiplicadores de estratégia (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). Na CLI, `verum verify --timeout` tem como
padrão `120` segundos. Causas comuns de estouro de tempo:

- Quantificador ilimitado: `forall x: Int. P(x)` → limite-o — `forall x in 0..n. P(x)`.
- Não linearidade pesada: escale para `@verify(thorough)` ou execute
  `verum verify --solver portfolio` para tentar múltiplas estratégias de
  verificação.
- Resultado em cache desatualizado: `verum clean` e tente novamente.

Aumente por projeto em `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### "Os backends de verificação discordaram sobre a obrigação" {#verification-backends-disagreed-on-obligation}

Uma execução de validação cruzada com motor duplo (`@verify(reliable)` ou
`@verify(certified)`) encontrou dois backends independentes discordando.
Capture o código-fonte que falhou juntamente com o rastro de verificação e
as consultas despejadas para que o problema possa ser investigado:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "Vejo que minha obrigação é verdadeira, mas a verificação automatizada não consegue provar" {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Três alavancas:
1. **Adicione um predicado auxiliar puro** que nomeie a propriedade-chave
   para que o verificador possa reutilizar o fragmento em vez de rederivá-lo.
2. **Forneça uma dica via `have`** dentro de um bloco de prova:
   `have h: x < y by auto;`.
3. **Promova para `@verify(proof)`** (ou `@verify(certified)` quando você
   também precisar de um certificado de prova exportável) e escreva a prova
   por táticas explicitamente.

### "Não é possível refletir uma função refletida — NotReflectable" {#cannot-reflect-a-reflected-function-notreflectable}

A função violou o portão de solidez (pura + total + fechada). Verifique:
- Pura: sem I/O, sem mutação, sem contexto.
- Total: cobre toda entrada. Use uma medida `decreases` na recursão.
- Fechada: sem variáveis livres capturadas do ambiente.

Veja [reflexão de refinamentos → limitações](/pt-br/docs/verification/refinement-reflection).

## Problemas em tempo de execução {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

O CBGR (referências geracionais baseadas em capacidades) capturou uma
referência pendente ou um cabeçalho de geração/época inválido.
`UseAfterFreeError` carrega:
- O nome do tipo alvo (`type_name`).
- A geração e a época esperadas (`expected_gen`, `expected_epoch`) versus o
  par observado `(actual_gen, actual_epoch)` (`actual`).
- Uma `description` de diagnóstico.

Isso geralmente indica uma `&unsafe T` mantida além do tempo de vida de seu
alvo, uma arena redefinida enquanto um identificador ainda estava ativo ou
uma referência que sobreviveu à sua alocação. Revise o comentário `SAFETY`
de todo bloco `&unsafe` e garanta que a invariante afirmada se mantém.

### "stack overflow" (estouro de pilha) {#stack-overflow}

Recursão profunda. Escolha uma das abordagens:
- Reescreva como iteração com uma lista de trabalho explícita.
- Aumente o tamanho da pilha de tarefas geradas em `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 usa o padrão do sistema operacional).
- Use um trampolim / estilo de passagem de continuação (*continuation-passing style*)
  para cadeias de chamadas mutuamente recursivas.

### "attempt to panic during panic" (tentativa de pânico durante um pânico) {#attempt-to-panic-during-panic}

Um destrutor (`fn drop`) entrou em pânico enquanto o processo já estava em
desenrolamento de pilha (*unwinding*). Torne `drop` infalível: absorva ou
registre erros dentro dele, não os propague.

### "nursery task panicked" (tarefa de nursery entrou em pânico) {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Com `on_error: cancel_all`, as tarefas irmãs são canceladas e a *nursery*
retorna `NurseryError.Panic(msg)`. Capture com
`recover { NurseryError.Panic(msg) => ... }` se o pânico for recuperável;
caso contrário, deixe-o propagar.

## Problemas de desempenho {#performance-issues}

### "Meu laço crítico (*hot loop*) está lento" {#my-hot-loop-is-slow}

Execute `verum analyze --escape` para inspecionar as taxas de promoção do
CBGR e ver por que referências individuais permaneceram no Nível 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Uma taxa de promoção baixa significa que a maioria das referências `&T` está
executando verificações em tempo de execução. Opções:
1. Refatore para que as referências não escapem — por exemplo, iterando sobre
   uma coleção local ou fatia (*slice*).
2. Peça `&checked T` explicitamente; o compilador informará por que não
   consegue provar a segurança.
3. Para laços internos comprovadamente críticos, use `&unsafe T` com uma
   justificativa `// SAFETY: ...`.

### "A compilação está lenta" {#build-is-slow}

```bash
verum build --timings
```

imprime os tempos por fase. Culpados habituais:
- Verificação de contratos e refinamentos em um arquivo grande com muitas
  funções `@verify(formal)`: limite a verificação formal às funções críticas,
  ou defina perfis nomeados `[verify.profiles.<name>]` em `verum.toml` e
  selecione-os com `verum verify --verify-profile <name>`.
- Geração de código nativo LLVM (AOT) em um `cog` grande: aumente
  `codegen_units` em `[profile.release]` (mais paralelismo, um pouco menos
  de *inlining* entre unidades).

### "O binário de release está muito grande" {#release-binary-too-large}

Ajuste a otimização de release e LTO em `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Remova símbolos na compilação via sinalizadores de CLI:

```bash
verum build --release --lto full --strip
```

Despeje o VBC com `verum build --emit-vbc` e inspecione a desmontagem
`.vbc.txt` emitida em busca de funções superdimensionadas (expansão ampla de
macros é uma causa comum).

## Problemas na cadeia de ferramentas (*toolchain*) {#toolchain-issues}

### "verum: command not found" após a instalação {#verum-command-not-found-after-install}

O instalador coloca o binário em `~/.verum/bin`. Adicione-o ao `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml not found" {#verum-toml-not-found}

Você está executando `verum build` fora de um diretório de projeto. Ou faça
`cd` para o diretório do projeto, ou passe o caminho do projeto (ou arquivo
`.vr`) posicionalmente: `verum build path/to/project`.

### "O LSP não está respondendo" {#lsp-not-responding}

No seu editor, inspecione o canal de saída do Verum Language Server (por
exemplo, Output → Verum Language Server no VS Code, ou `:LspLog` no Neovim).
Causas habituais:
- Binário `verum` errado no `PATH`; verifique `verum --version`.
- Workspace sem `verum.toml`; o LSP precisa de uma raiz de projeto.
- Projeto grande na primeira abertura; a indexação inicial pode levar
  dezenas de segundos.

### "`@verify(proof)` ou `@verify(certified)` precisa de um termo de prova" {#verify-proof-or-verify-certified-needs-a-proof-term}

Estratégias que exigem termos de prova verificados pelo núcleo rejeitam
declarações cujas obrigações não podem ser descarregadas sem um corpo de
prova. Comece com `proof by auto;` no teorema ou lema e refine passo a passo
usando táticas (`have`, `induction`, `rewrite`, `smt`). Veja
[verificação → provas](/pt-br/docs/verification/proofs).

## Problemas de empacotamento {#packaging-issues}

### "Divergência de checksum do arquivo de publicação" {#publication-archive-checksum-mismatch}

O cliente calcula o hash dos bytes exatos do arquivo-fonte compactado e
compara o resultado com o checksum nos metadados de publicação antes de
enviar uma requisição HTTP. Recrie o arquivo compactado e seus metadados
juntos e garanta que o arquivo não seja alterado entre o cálculo do seu
resumo criptográfico (*digest*) e o envio.

Um conflito de versão no registro é uma resposta separada do servidor. Veja
[publicação](/pt-br/docs/tooling/cog-packages#publishing) para as verificações
do cliente e os limites de integração com o registro.

### "Conflito de versões de dependência" {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Alinhe as restrições de versão em `[dependencies]` entre os *cogs* (por
exemplo, atualizando `cog-a` para uma versão compatível com `2.0` ou
selecionando uma versão compatível de `cog-b`), e então atualize
`Verum.lock` com `verum deps update`.

## Falhas fatais do compilador (pânicos, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Se `verum` travar — entrar em pânico ou encerrar com `[1] … segmentation fault` —
a cadeia de ferramentas já capturou os detalhes. Não execute novamente com
registro personalizado; basta ler o relatório que o relator acabou de gravar.

### Localize o relatório {#locate-the-report}

```bash
verum diagnose list
```

Cada linha mostra o caminho do relatório, o tipo (`panic` vs. sinal fatal),
a mensagem, a identidade da compilação e a *última fase conhecida* do
pipeline de compilação. Essa fase geralmente é suficiente para categorizar
a falha fatal.

### Leia o relatório mais recente {#read-the-most-recent-report}

```bash
verum diagnose show                       # formato completo legível por humanos
verum diagnose show --json                # formato estruturado
verum diagnose show --scrub-paths         # seguro para colar publicamente
```

O relatório contém:

- o comando `verum …` exato, o diretório de trabalho atual (`cwd`) e o
  ambiente filtrado;
- a identidade da compilação (versão do `verum`, SHA do git, perfil, alvo,
  versão do `rustc`) — o bastante para qualquer pessoa reproduzir a compilação;
- uma trilha de migalhas (*breadcrumb trail*) até a fase que falhou
  (por exemplo, `compiler.phase.generate_native`, `compiler.phase.verify`);
- um *backtrace* do Rust.

Se o *backtrace* mostrar apenas símbolos LLVM embaralhados (*mangled*),
recompile com o perfil `release-debug-tables` e tente novamente — as tabelas
de linha vão para um pacote externo `.dSYM` / `.dwp` e o relator as coleta
automaticamente:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # reproduza a falha fatal
verum diagnose show                              # file:line agora é resolvido
```

### Abra uma issue {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz para anexar
verum diagnose submit --dry-run                  # ou deixe o gh fazer isso
```

`submit` compõe uma issue do GitHub por meio da CLI `gh`, pré-preenchida com
o resumo do relatório mais recente (caminhos higienizados). Veja
**[Ferramentas → Diagnósticos de falhas fatais](/pt-br/docs/tooling/diagnostics)**
para o fluxo de trabalho completo.

## Obtendo mais ajuda {#getting-more-help}

- `verum explain E####` — explicação detalhada de um código de diagnóstico.
- [Diagnósticos de falhas fatais](/pt-br/docs/tooling/diagnostics) — relatórios,
  migalhas de rastreamento (*breadcrumbs*), tratamento de sinais.
- [Glossário](/pt-br/docs/reference/glossary) — todos os termos definidos.
- [FAQ](/pt-br/docs/guides/faq) — perguntas conceituais comuns.
- Discussões no GitHub no repositório do projeto
- IRC / Matrix: #verum na libera.chat