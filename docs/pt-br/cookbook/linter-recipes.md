---
sidebar_position: 36
title: Receitas do linter
description: "Documentação do Verum: Receitas do linter."
locale: "pt-br"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/pt-br/docs/cookbook/linter-recipes"
---

# Receitas do linter {#linter-recipes}

Trechos prontos para copiar e colar e colocar o `verum lint` no fluxo de
trabalho diário de desenvolvimento. Para o esquema `[lint]`, consulte
**[Referência → Configuração do lint](/pt-br/docs/reference/lint-configuration)**;
para a semântica individual das regras, consulte
**[Referência → Regras de lint](/pt-br/docs/reference/lint-rules)**.

## Início rápido {#quick-start}

Comece a partir de um módulo Verum limpo para o lint que usa refinamentos explícitos,
ramificações exaustivas e zero vinculações não utilizadas antes de executar `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Diagnóstico local "o que está quebrado agora" {#local-what-s-broken-right-now}

```bash
verum lint                        # executa todas as regras integradas na severidade padrão
verum lint --format human         # sublinhado de trecho, colorido, legível por humanos
verum lint --format json | jq .   # NDJSON para análise ad-hoc
verum lint --explain todo-in-code # documentação completa de uma regra
verum lint --explain todo-in-code --open  # abre a página de documentação no navegador
verum lint --list-rules           # todas as regras que o binário conhece
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # reexecuta o lint ao salvar (debounce de 300 ms)
```

O formato `--format human` é aquele que usuários de rust / clippy / ruff
já reconhecem — código da regra entre colchetes, caminho do arquivo com
`--> `, linha de código sublinhada com circunflexos e sugestão de ajuda.
Defina `NO_COLOR=1` nos logs de CI.

## Adotando o modo estrito incrementalmente com uma linha de base — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Ativar uma predefinição de lint mais estrita em um repositório que tem 200
avisos existentes é o clássico problema da *"boa ideia que nunca acontece"*.
`--write-baseline` registra um retrato do estado atual em um arquivo JSON
versionado no repositório; execuções futuras falham apenas nos problemas
que *não* estão na linha de base (*baseline*).

```bash
# 1. Registra o retrato dos N problemas atuais. Faça commit do arquivo.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. A partir de agora, o CI falha apenas em NOVOS problemas. Os 200 avisos
#    existentes ficam silenciados até que a equipe cuide deles.
verum lint --severity warn --max-warnings 0
```

Quando alguém corrige um aviso antigo, a regra deixa de disparar, então a
próxima execução de `--write-baseline` o remove da linha de base (entradas
que não aparecem na execução atual são podadas automaticamente).

Política de correspondência:
- (rule, file, message_hash) devem corresponder exatamente.
- A posição da linha pode variar em ±5 — mover um comentário TODO três
  linhas para baixo não invalida a supressão. Além de ±5, o problema é
  tratado como um novo disparo.

Opções de CLI:

| Opção | Efeito |
|------|--------|
| `--baseline FILE` | Lê supressões de FILE (padrão `.verum/lint-baseline.json` se existir). |
| `--no-baseline` | Desativa a consulta à linha de base nesta execução. |
| `--write-baseline` | Registra o conjunto de problemas da execução atual em FILE; sai com código 0 mesmo havendo problemas. |

O caminho padrão da linha de base é detectado automaticamente — se
`.verum/lint-baseline.json` existir, ele é usado sem nenhuma flag. Assim,
executar `verum lint` após criar uma linha de base já faz a coisa certa.

## Hook de pré-commit {#pre-commit-hook}

O caminho rápido — um comando, sem copiar e colar:

```bash
verum hooks install
```

Isso grava `.git/hooks/pre-commit` executando
`verum lint --since HEAD --severity error` e `verum fmt --check`.
O script carrega um marcador de cabeçalho para que `verum hooks uninstall`
remova apenas hooks gravados por nós — um hook escrito manualmente nunca é
sobrescrito silenciosamente.

```bash
verum hooks status      # o hook está instalado? é nosso?
verum hooks install --force   # sobrescreve um hook existente
verum hooks uninstall   # remove (apenas se pertencer a nós)
```

Quando você precisar de um hook personalizado (verificações extras,
portões específicos do projeto), eis a receita manual:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Sai com 0 rapidamente se nenhum arquivo .vr foi alterado
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Validação do esquema — falha rápido se verum.toml estiver inválido
verum lint --validate-config

# 2. Executa o linter apenas na severidade error — avisos / info não
#    bloqueiam commits, mas aparecem no editor.
verum lint --severity error

# 3. Opcional: orçamento de avisos para limpeza gradual
verum lint --severity warn --max-warnings 50
```

Salve como `.git/hooks/pre-commit` e torne-o executável com `chmod +x`.

## Fixar um projeto no modo "estrito" {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Permite um pequeno conjunto de exceções para padrões conhecidos.
[lint.severity]
todo-in-code = "warn"        # não falha o CI por causa de TODOs

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` promove todo aviso de Segurança / Verificação a
erro. A substituição abre exceções para `tests/` e `benches/` para que
padrões exclusivos de testes não quebrem o build.

## Relato de problemas apenas do PR {#pr-only-issue-reporting}

`--since GIT_REF` analisa apenas arquivos alterados desde REF, mas relata
*todos* os problemas nesses arquivos — problemas pré-existentes também
aparecem. Para portões do tipo *"mantenha este PR limpo"*, normalmente você
quer apenas os NOVOS problemas introduzidos pelo diff. É isso que
`--new-only-since` faz:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Como funciona:

1. Executa o lint em HEAD (o branch do PR) → conjunto A.
2. Cria um `git worktree add --detach <REF>` em um diretório temporário e
   executa o lint nele → conjunto B.
3. Relata A − B (casados por regra, arquivo, linha e hash da mensagem).
4. Limpa a worktree.

A abordagem com worktree garante que o índice / área de staging do usuário
nunca seja perturbado e que uma edição simultânea na árvore ativa não
altere o resultado durante a execução. Mutuamente exclusivo com `--since`.

## Portão de CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` emite anotações
`::error file=…,line=N,col=M,title=<rule>::<msg>` que aparecem *inline no
diff do PR* na interface do GitHub — sem necessidade de uma etapa extra de
relatório.

## Portão de CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Receita completa de CI (produção) {#comprehensive-ci-recipe-production}

Este pipeline combina todas as flags estáveis na ordem recomendada para um
CI robusto em produção:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

O que cada etapa oferece:

- **validate-config** — falha rápida em um `verum.toml` malformado. Custo baixo.
- **--new-only-since** — falha o PR apenas em NOVOS problemas para que a
  linha de base de ruído legado não bloqueie todas as alterações.
- **--max-warnings + --baseline** — verificação do repositório completo após
  o portão do PR. A linha de base silencia os 200 avisos legados; o
  orçamento mantém a equipe disciplinada para não adicionar mais.
- **Envio de SARIF** — executa mesmo em caso de falha (`if: always()`) para
  que o GitHub Code Scanning receba o relatório independentemente do
  resultado do build.

## Migrando uma base de código legada {#migrating-a-legacy-codebase}

Passo 1 — comece por `minimal` para que apenas erros graves apareçam:

```toml
[lint]
extends = "minimal"
```

Passo 2 — ative as regras uma a uma:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # adicione quando estiver pronto para corrigir imports
deprecated-syntax     = "error"       # já era error em minimal
empty-refinement-bound = "error"      # guiada por AST, zero falsos positivos
```

Passo 3 — assim que a base de código estiver limpa, mude para `recommended`:

```toml
[lint]
extends = "recommended"
```

## Correção automática dos ganhos fáceis {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # aplica a sugestão de todas as regras corrigíveis
verum lint --fix && git diff      # revisa o resultado
```

Por exemplo, `--fix` pode substituir `Vec<T>` por `List<T>`. Para uma
chamada `Box::new(x)` do Rust, o diagnóstico `deprecated-syntax` sugere a
edição manual `Heap.new(x)`.

## Suprimindo um problema {#suppressing-one-issue}

Use `@allow / @deny / @warn` no código-fonte para o caso pontual no local
da chamada — quando a supressão pertence *ao lado do código* que ela
explica, e não em um arquivo de configuração distante:

```verum
@allow("unused-import", reason = "necessário para a macro derive enxergá-lo")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

O primeiro argumento é um **literal de string** (os nomes de regras usam
kebab-case, que não pode ser analisado como um identificador Verum). O
escopo da supressão é o trecho de código do item; a correspondência mais
específica (menor) vence em caso de sobreposição; atributos no código-fonte
sempre vencem `[lint.severity]` e flags de CLI.
Consulte **[Referência → Registro de atributos → Supressão de lint](/pt-br/docs/reference/attribute-registry#lint-suppression-promotion)**.

Você também pode suprimir no nível da regra via configuração:

```toml
[lint.severity]
unused-import = "off"       # globalmente
```

…ou por arquivo, quando o ruído está concentrado em um conjunto conhecido
de caminhos (módulos legados, código gerado de integração, testes de
integração):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Os padrões glob entendem `**`, `**/`, `/**`, `*` (segmento único) e um `*`
genérico de substring. Quando vários padrões correspondem ao mesmo arquivo,
o mais específico (mais longo) vence.

## Detectando armadilhas de tipos de refinamento {#catching-refinement-type-traps}

Duas regras guiadas por AST encontram erros que nenhum outro linter
enxerga:

```verum
type Always is Int{ true };                  // dica: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // ERRO: empty-refinement-bound
//                                              o intervalo `101..=49` é vazio
```

`Empty` é impossível de construir — todo local de chamada que acreditava
ter um valor de `Empty` é código morto. Detectar isso no momento do lint é
muito mais barato do que em tempo de execução.

## Criar uma regra AST local ao projeto {#author-a-project-local-ast-rule}

Quer proibir `.unwrap()` no código de produção sem escrever um passo em
Rust? `[lint.custom.ast_match]` descreve o formato da AST declarativamente:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` ou `expect(\"por quê\")` em vez de unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Outros formatos disponíveis prontos para uso:

```toml
# Proíbe toda chamada direta a `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "pânicos devem ficar atrás de uma pré-condição verificada por refinamento"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Destaca todo item `@deprecated` — útil antes de fechar uma release.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "itens @deprecated devem ser removidos antes do lançamento"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Proíbe todo bloco `unsafe { ... }` na camada de aplicação.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe é reservado para o runtime / pontes FFI"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Regras de padrão AST são estritamente mais precisas do que regras regex —
elas percorrem o módulo analisado via `verum_ast::visitor::Visitor`,
portanto não disparam em texto dentro de literais de string ou comentários.
Observe que `paths` e `exclude` de `[[lint.custom]]` correspondem a
substrings literais de caminho (como `"src/"` ou `"src/legacy/"`), ao
contrário de `[lint.per_file_overrides]`, que usa padrões glob. Regras
personalizadas participam de `[lint.severity]`, substituições por arquivo e
`@allow(...)` exatamente como as regras integradas.

## Lendo a saída do lint programaticamente {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # contagem de erros
```

O esquema é estável entre versões — consulte a seção
[configuração do lint § formatos de saída](/pt-br/docs/reference/lint-configuration#severity-output-fix-policy).

## Veja também {#see-also}

- **[Referência → Configuração do lint](/pt-br/docs/reference/lint-configuration)** — esquema completo.
- **[Referência → Regras de lint](/pt-br/docs/reference/lint-rules)** — cada regra + exemplo.
- **[Arquitetura → Motor de lint](/pt-br/docs/architecture/lint-engine)** — detalhes internos (varredura de texto + AST).
- **[Ferramentas → CLI](/pt-br/docs/tooling/cli)** — referência rápida de `verum lint`.
