---
sidebar_position: 13
title: Fluxo de Trabalho na CLI
description: "Verifique contratos Verum, diagnostique provas com falha e use relatórios JSON com segurança em CI."
locale: "pt-br"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/pt-br/docs/verification/cli-workflow"
---

# Fluxo de Trabalho na CLI {#cli-workflow}

Comece com `verum check` para detectar erros de sintaxe e de tipo. Use `verum verify` para testar o contrato em si. O [exemplo prático](#4-typical-invocations) acompanha uma pós-condição válida, uma quebrada e uma divisão por zero por meio da mesma CLI.

## Início rápido {#quick-start}

Salve este módulo autônomo para testar `verum check`, `verum verify` e `verum run --interp` em sequência:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Visão geral dos comandos {#1-command-overview}

Use `check` e `verify` durante a edição. Para uma revisão mais ampla, execute `analyze` no projeto e `audit` nas suposições de confiança. `smt-info` descreve os solucionadores disponíveis e `smt-stats` lê a telemetria. Veja [comandos da CLI](../tooling/cli.md) para o conjunto completo de ferramentas.

## 2. `verum check` — Arquivos e projetos {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Flags {#flags}

Para um arquivo, `--parse-only` interrompe após a análise sintática. Use `--script` com um arquivo que exija sintaxe de script, ou `--workspace` para um workspace. As duas flags não podem ser combinadas.

### Códigos de saída {#exit-codes}

Uma verificação bem-sucedida retorna `0`. Um erro de compilação durante a análise sintática ou verificação de tipos de um arquivo retorna `101`. Trate qualquer outra saída diferente de zero como um erro separado e leia o diagnóstico.

## 3. `verum verify` — Contratos e teoremas {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Com `FILE`, o verificador analisa um arquivo. Use `--function NAME` para selecionar uma declaração. Sem um caminho, execute o comando a partir da raiz do projeto. Para relatórios separados, dê a cada arquivo sua própria invocação e caminho de saída.

### Modos de verificação {#mode-flags-layer-1-verificationlevel}

O padrão é `--mode proof`. Use `thorough` ou `certified` para selecionar a estratégia correspondente. Para um arquivo, `cubical` e `dependent` também selecionam o caminho de prova. O modo `runtime` do projeto executa uma verificação sem provar os contratos.

### Escolhendo uma estratégia {#strategy-flags-layer-2-verifystrategy}

`verum verify` rejeita `--mode static` e não possui opção `--strategy`. Para inspecionar solicitações `@verify(...)` por declaração, use [despacho em escada](#ladder-dispatch-ladder).

### Seleção de solucionador {#solver-selection}

`--solver auto` é o padrão. Use `--solver capability` para roteamento baseado em capacidades ou `--solver portfolio` para solicitar várias estratégias. Registre a escolha ao comparar execuções.

### Tempo limite e orçamento {#timeout-and-budget}

`--timeout 60` define um tempo limite de solucionador em segundos. `--budget 5m` limita uma execução de projeto e uma consulta já em andamento pode terminar depois. Com `FILE`, a CLI avisa e ignora `--budget`.

### Contraexemplos {#counterexamples}

Um resultado `failed` pode incluir um modelo textual em `counterexample`. Confira os valores contra a condição que falhou. Um modelo ausente ou um `timeout` não estabelece um [contraexemplo](./counterexamples.md).

### Criação de perfil {#profiling}

`--profile` separa o tempo de análise, preparação de prova e verificação. `--profile-obligation` também lista até dez das verificações mais lentas. Tanto `--profile-obligation` quanto `--export PATH` habilitam a criação de perfil. Adicione `--show-cost` para sugestões.

### Exportação {#export}

`verum verify FILE --export report.json` grava um relatório de verificação. Use um caminho novo para cada execução, separado do arquivo-fonte. Erros precoces podem deixar um relatório anterior intacto.

O relatório do projeto mostra o resultado de cada arquivo em `files[].status`. A estratégia de prova aparece em `mode`. Quando `mode` é `compare`, a estratégia aparece em `comparison_strategy`. `budget_status` vale `exhausted` se o limite de tempo fez com que um arquivo ou uma etapa de comparação (`runtime_check`) fosse ignorado com a marca `skipped_budget`. O valor é `exceeded` quando todo o trabalho termina após o prazo sem pular etapas. Em ambos os casos o código de saída é `105`.

`verum export` e seu alias `verum export-proofs` suportam `typed-ir` e `owl2-fs`. Solicitações de certificados de prova Lean, Coq, Agda, Dedukti ou Metamath retornam `106` antes de gravar a saída. Veja [exportação de provas](./proof-export.md).

### Modos de comparação e interativos {#comparison-and-interactive-modes}

Para um projeto, `--compare-modes` compara a verificação de provas com a verificação isolada. `--interactive` e `--interactive-tactic` abrem a mesma sessão interativa. Omita `FILE` para essas opções.

### Despacho em escada (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` executa o despachante do projeto separadamente. Leia `theorems[].verdict`. `open` e `timeout` fazem a execução falhar. `dispatch_pending` é uma falha para `thorough` e `certified` e consultivo nos demais casos. Apenas `closed` significa que o despachante fechou a obrigação.

Um teorema pendente conta uma vez em `pending_strict` se alguma estratégia declarada for `thorough` ou `certified`. Em `totals`, `dispatch_pending` inclui `pending_strict`. Um valor positivo de `hard_failures` retorna `105`. `hard_failures = open + timeout + pending_strict`.

### Verificação incremental com cache de fechamento (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Em modo de projeto, `--closure-cache` solicita o cache de teoremas. `--closure-cache-root PATH` seleciona o diretório e também solicita o cache. Compare execuções com as mesmas [entradas](../tooling/incremental-cache.md) e confira os acertos reais de cache antes de atribuir uma aceleração à reutilização.

### Flags de depuração {#debug-flags}

`--dump-smt DIR` e `--solver-protocol` ajudam a inspecionar consultas do solucionador. `--check-smt-formula FILE` verifica uma fórmula SMT bruta separadamente. `--smt-proof-preference` por si só não produz certificado.

Uma lista de arquivos alterados de `--diff` não garante que apenas esses arquivos serão verificados. Forneça ao comando um caminho específico quando o isolamento importar.

### Códigos de saída {#exit-codes-1}

Uma execução normal de `verum verify FILE` retorna `0` em caso de sucesso. Erros de verificação, incluindo obrigações com falha e tempos limite, retornam `105`. A CLI pode gravar JSON antes de retornar `105`. Outros erros, como argumentos inválidos, podem ter códigos diferentes.

## 4. Leitura de três resultados de verificação {#4-typical-invocations}

Salve isto como `sample.vr` em um diretório novo. Todas as três funções passam na verificação de tipos. Apenas a primeira satisfaz todas as obrigações.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Verificar a entrada {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Isso detecta erros no código-fonte antes de você executar o verificador.

### 4.2 Verificar o valor inalterado {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Espere `0` e um resultado com `function` definido como `unchanged` e `status` definido como `proved`. O corpo retorna exatamente o valor prometido.

### 4.3 Contestar a pós-condição {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Espere `105` e `failed` para `broken`. O corpo ainda retorna `x`. Qualquer modelo com `result = x` contradiz a desigualdade estrita. Confira essa relação para qualquer inteiro que o solucionador escolher.

### 4.4 Encontrar uma falha no corpo {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Espere `105` e `failed` para `quotient`. Mesmo sem uma pós-condição explícita, a divisão deve ser segura. O modelo fornece `b = 0`. Decida se deve exigir um divisor diferente de zero ou tratar zero no corpo.

Os campos a seguir vêm de `results[0]` em `quotient.json`. O modelo é texto e sua formatação pode variar.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Verificar uma alteração em CI {#4-5-migration-audit}

Execute o original e uma cópia com apenas uma condição alterada. Exija uma linha de base bem-sucedida, a falha pretendida na declaração alterada e desfechos inalterados para as outras. Um erro de análise sintática, tempo limite ou falha não relacionada invalida este teste.

## 5. `verum analyze` — suíte de análise estática {#5-verum-analyze-static-analysis-suite}

Inspecione o escape de referências, o uso de contextos e a cobertura de refinamentos com `--escape`, `--context` ou `--refinement`. Use `--all` para solicitar os três.

## 6. `verum smt-stats` — Estatísticas do solucionador {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` lê as estatísticas registradas do solucionador. Salve-as antes de `--reset`. Um resumo de sessão pode incluir mais do que o arquivo que você está investigando.

## 7. `verum smt-info` — diagnósticos de backend {#7-verum-smt-info-backend-diagnostics}

Compare `verum smt-info --json` localmente e em CI quando a mesma entrada produzir resultados diferentes.

## 8. `verum audit` — enumeração da fronteira confiável {#8-verum-audit-trusted-boundary-enumeration}

Use `verum audit --proof-honesty` para inspecionar a qualidade das provas e `--framework-axioms` para revisar suposições. Selecione `--format json` para saída de auditoria legível por máquina.

## 9. Referência do arquivo de configuração {#9-configuration-file-reference}

No `verum.toml` do projeto, defina um orçamento padrão e opcionalmente sobrescreva-o em um perfil nomeado.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Selecione este perfil de projeto com `verum verify --verify-profile release`. Um `--budget` explícito tem precedência.

## 10. Interoperabilidade {#10-interoperability}

### 10.1 Contrato de código de saída {#10-1-exit-code-contract}

Em CI, verifique o código de saída do processo e depois faça a correspondência de cada declaração esperada por `results[].function`. Verifique `status` e inspecione `diagnostic` quando presente. Rejeite resultados ausentes ou duplicados.

Conte `proved` e `tactic_checked` separadamente. `no_obligations` significa que não havia nada a provar. `assumed`, `admitted`, `skipped` e `timeout` não podem demonstrar uma prova concluída.

Um teorema pode aparecer como `theorem workspace_window_fits` no campo `function`. Mantenha o prefixo ao fazer a correspondência do nome. Para um teste negativo, verifique também se `counterexample` contém a testemunha esperada.

O total de `failed` inclui três desfechos. Verifique `results[].status` para cada declaração. Uma linha `failed` pode incluir um contraexemplo. Uma verificação `interrupted` parou cedo, e uma verificação `inconclusive` não conseguiu decidir a afirmação. Ambas a deixam em aberto.

### 10.2 Ler o formato JSON correspondente {#10-2-json-schema-stability}

`verify FILE --export PATH` produz `results` e contagens agregadas. `verify --ladder --ladder-format json` produz `theorems` e `totals`. `audit --format json` tem seu próprio formato. `verum verify` não possui uma flag geral `--json`.

### 10.3 LSP e Studio {#10-3-lsp}

`--lsp-mode` ou `VERUM_LSP_MODE` emite um diagnóstico JSON por linha. `--export` e os códigos de saída usuais continuam válidos. Na verificação de um projeto com `--mode runtime` sem comparação, a CLI emite texto simples e ignora `--budget` e `--export`.

O [Studio](../tooling/studio.md) usa `verum-source-replay` para verificações individuais de prova. Registre a declaração e o perfil selecionados junto a qualquer relatório separado da CLI.

## 11. Tabela rápida de solução de problemas {#11-troubleshooting-quick-table}

| Sintoma | Ação |
| --- | --- |
| Nenhum relatório | Verifique o diretório de destino, os diagnósticos de código-fonte e o modo LSP. |
| Sucesso inesperado | Verifique o nome da declaração e procure por `no_obligations` ou um conjunto de resultados vazio. |
| Verificação lenta | Use `--profile-obligation` para separar o tempo do solucionador da análise e da preparação. |
| Certificado ausente | Verifique o formato solicitado e o diagnóstico para `106`. |

## 12. Veja também {#12-see-also}

- [Verificação gradual](./gradual-verification.md)
- [Núcleo confiável](./trusted-kernel.md)
- [Roteamento SMT](./smt-routing.md)
- [Contraexemplos](./counterexamples.md)
- [Ferramental → CLI](../tooling/cli.md)
