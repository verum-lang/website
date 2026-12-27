---
sidebar_position: 11
title: Configuração de lint
description: "Documentação do Verum: Configuração de lint."
locale: "pt-br"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/pt-br/docs/reference/lint-configuration"
---

# Configuração de `[lint]` {#lint-configuration}

`verum lint` lê sua política a partir do bloco `[lint]` em `verum.toml`,
ou — quando você preferir manter o manifesto limpo — de um arquivo
dedicado `.verum/lint.toml`. O esquema espelha o restante do manifesto
(`[verify]`, `[linker]`, `[codegen]`), de modo que adotá-lo parece
familiar no instante em que você já configurou qualquer outra coisa no
Verum.

O que o diferencia dos linters que você já usou antes é que as regras
são **cientes da linguagem** de formas que um visitante genérico de AST
não consegue ser:

- **Ciente de refinamentos** — as regras podem ler formas de predicados
  (`Int{ x > 0 }`) e reagir a restrições redundantes ou ausentes.
- **Ciente de capacidades** — as regras de `[lint.capability_policy]` são
  configuradas para anotações explícitas de capacidade (observação: `@cap(...)`
  ainda não está registrado no validador de atributos e emite `W0400`; veja o
  [registro de atributos](/pt-br/docs/reference/attribute-registry)).
- **Ciente de contextos** — a cláusula `using [Database, Logger]` é uma
  entrada de regra de primeira classe.
- **Ciente dos níveis de CBGR** — referências gerenciadas `&` (~15 ns) vs
  `&checked` (0 ns) vs `&unsafe` aparecem nos diagnósticos, com regras de
  orçamento impondo tetos de custo por módulo.

A referência abaixo documenta o esquema completo de configuração do
`verum lint`.

## Início rápido {#quick-start}

Os padrões são sensatos — um projeto sem bloco `[lint]` usa a
predefinição `recommended`. Para personalizar:

```toml
# verum.toml
[lint]
extends = "recommended"           # ou "minimal" | "strict" | "relaxed"

# ajustar a severidade por regra
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# parâmetros específicos de regra
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# substituições por arquivo
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

É só isso. As seções restantes mostram todos os ajustes disponíveis.

### Exemplo executável sem avisos de lint {#runnable-lint-clean-example}

Salve o arquivo a seguir e execute `verum lint` junto com `verum run` para confirmar que tipos refinados, parâmetros emprestados e asserções explícitas passam pelas predefinições `recommended` e `strict` sem avisos:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## `[lint]` de nível superior {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # predefinição base (§ Predefinições)
disabled = []                     # regras a silenciar (sinônimo: severity = "off")
denied   = ["deprecated-syntax"]  # regras forçadas para severidade error
allowed  = []                     # regras silenciadas (verbos da classe de lint "allow")
warned   = []                     # regras forçadas para warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Chave | Tipo | Padrão | Significado |
|---|---|---|---|
| `extends` | string | `"recommended"` | Predefinição integrada a herdar. Veja [§ Predefinições](#presets). |
| `disabled` | lista de strings | `[]` | Regras a desabilitar por completo. Mesmo efeito de `severity.<rule> = "off"`. |
| `denied` | lista de strings | `[]` | Força a severidade para `error`. |
| `warned` | lista de strings | `[]` | Força a severidade para `warn`. |
| `allowed` | lista de strings | `[]` | Silencia (sinônimo de `disabled`; convenção libtest). |
| `include` | lista de globs | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Arquivos que o linter percorre. |
| `exclude` | lista de globs | `["target/**", "vendor/**"]` | Subtraído de `include`. |

## Severidade por regra {#per-rule-severity}

Substitua o nível padrão de uma regra sem desabilitá-la:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # equivalente a disabled = ["todo-in-code"]
```

Valores aceitos: `error | warn | info | hint | off`.

A lista de nomes de regras é validada no carregamento — erros de
digitação aparecem como
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Configuração por regra {#per-rule-configuration}

Regras com parâmetros ficam sob `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # exige formato de TODO

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` sem correspondências

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Cada regra documenta suas opções em `verum lint --explain <rule>`.
Chaves desconhecidas dentro da seção de uma regra conhecida são erros.

## Substituições por arquivo {#per-file-overrides}

Correspondência por glob (ou substring) contra o caminho relativo:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Cada substituição aceita as mesmas chaves que o nível superior:
`allow`, `deny`, `warn`, `disable`, `include` (substitui o pai),
`exclude`.

## Perfis {#profiles}

Perfis nomeados são selecionados via `verum lint --profile <name>` (ou
pela variável de ambiente `VERUM_LINT_PROFILE`). Perfis herdam por padrão
e podem substituir qualquer chave de nível superior:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Isso espelha `[verify.profiles.<name>]`.

## Arquitetura / camadas {#architecture-layering}

Camadas e listas de proibição transformam restrições de importação de
módulos em regras impostas mecanicamente:

```toml
[lint.architecture]
strict_layering = true                 # erro em qualquer importação proibida
report_metrics  = true                 # exibe dicas de fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# sensível à direção: "X não pode importar de Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Resolução: todo `mount X.Y.Z` é confrontado com as regras da camada do
arquivo importador mais quaisquer proibições explícitas. Violações
aparecem como ocorrências de lint `architecture-violation`.

## Convenções de nomenclatura {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # tipos FFI seguem a convenção estrangeira
```

Valores reconhecidos: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`. Valores
não reconhecidos são erros de carregamento de configuração.

## Blocos de política exclusivos do Verum {#verum-unique-policy-blocks}

Estes blocos são o recurso diferencial do linter — nenhuma outra
linguagem os possui porque nenhuma outra linguagem expõe tipos de
refinamento, um sistema de contextos, capacidades e um modelo de memória
em níveis diretamente no nível de tipos.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # funções públicas: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # parâmetros refinados implicam @verify
disallow_redundant_refinements    = true   # `Int{ true }` etc.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Status prospectivo do atributo @cap(...)"}
As chaves de esquema de `[lint.capability_policy]` abaixo são analisadas em
`verum.toml`, mas `@cap(...)` ainda não está registrado no validador de atributos
do compilador (usar `@cap(...)` atualmente emite `W0400`; veja
[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ declaração @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

As chaves `forbid`, `allow` e `forbid_all` espelham listas explícitas no
estilo VPN. A resolução segue a precedência por glob de seções do
manifesto (o caminho mais específico vence).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe obrigatório
```

Lido por `cbgr-budget-exceeded`. Quando um arquivo de perfil válido é
configurado via `measurements`, o lint compara o valor `deref_ns_p99`
registrado com o orçamento; caso contrário, recorre à estimativa estática
de 15 ns por desreferência.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # fn pública ⇒ @verify(...) obrigatório
default_strategy_for_lint     = "fast"     # qual modo a sugestão automática usa
```

## Política de documentação {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # esforço elevado — opcional (opt-in)
example_must_compile      = true           # blocos /// @example devem passar em `verum check`
```

## Política de estilo além da nomenclatura {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Política de severidade / saída / correção {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # proteção contra erros de digitação

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Níveis de `auto_fix`:

- `off` — nunca aplica, apenas sugere na saída.
- `safe-only` (padrão) — aplica regras que são formalmente comprovadas
  como não alteradoras da semântica (espaços em branco, clone
  redundante, conversão de importação glob para explícita).
- `all` — aplica toda regra que tenha um campo `suggestion`. Pode
  reformatar para melhorar a legibilidade; revise o diff.
- `manual` — emite um diff unificado para `target/lint/fixes.diff` para
  que o usuário o aplique.

## Esquemas de saída {#output-schemas}

Cada `--format` produz um fluxo estável e documentado — scripts de CI e
painéis podem confiar que o formato permanecerá o mesmo entre versões
de correção (patch releases).

### `--format human` — diagnósticos sublinhados por span {#format-human-span-underlined-diagnostics}

O formato que todo desenvolvedor Rust / Python / JS reconhece: código da
regra entre colchetes, caminho do arquivo com `--> `, a linha de código
infratora, um sublinhado com acentos circunflexos na coluna para a qual
o problema aponta e uma linha de ajuda quando a regra fornece uma
sugestão. Para `Box::new(5)`, o diagnóstico de alocação aparece na
coluna 13. Um segundo diagnóstico aponta para o separador `::` na
coluna 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

O comprimento do sublinhado percorre o token semelhante a identificador
a partir da coluna, limitado a 80 caracteres para que uma linha
excessivamente longa nunca preencha a tela. A cor ANSI é adicionada pelo
caminho existente sensível a `--color`; definir `NO_COLOR=1` produz o
mesmo diagnóstico em monocromático — útil para logs de CI que removem
códigos ANSI.

Este formato é o padrão recomendado para leitores humanos. O formato
`pretty` continua disponível (e é o padrão) por compatibilidade com
scripts existentes que analisam sua saída.

### `--format json` — JSON delimitado por nova linha {#format-json-newline-delimited-json}

Um problema por linha. Toda linha carrega `schema_version` para que um
consumidor possa verificar se entende o formato antes de analisar os
campos. Adicionar novos campos não quebra compatibilidade; renomear ou
remover campos incrementa a versão. O diagnóstico de alocação abaixo
está expandido para facilitar a leitura.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Campo | Tipo | Notas |
|---|---|---|
| `event` | string | Sempre `"lint"` para linhas de diagnóstico |
| `schema_version` | inteiro | `1` |
| `rule` | string | Nome da regra em kebab-case |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Caminho relativo ao diretório de invocação |
| `line` | inteiro | Indexado em 1 |
| `column` | inteiro | Indexado em 1 |
| `message` | string | Resumo legível por humanos |
| `fixable` | booleano | `true` quando `--fix` sabe como reparar este problema |
| `suggestion` | string | Texto de substituição / dica. Presente quando `fixable` é `true`; também pode aparecer em problemas não corrigíveis automaticamente como dica de ação manual |
| `fix.edits` | array | Edições estruturadas no estilo LSP quando há uma correção automática disponível. Presente apenas em problemas `fixable` que possuem uma substituição precisa. Cada elemento: `{start_line, start_column, end_line, end_column, new_text}`, todos indexados em 1. Adicionar este campo não quebra compatibilidade — `schema_version` permanece em 1; consumidores que não entendem `fix` o ignoram |

#### Fluxo contínuo + ordenação {#streaming-ordering}

`--format json` executa em **modo streaming** quando a execução não usa
nem `--baseline` (leitura ou `--write-baseline`) nem `--fix`. Os
diagnósticos são descarregados em stdout conforme a fase por arquivo de
cada arquivo é concluída, com achados entre arquivos emitidos ao final
da fase entre arquivos. O tempo até o primeiro byte cai da "latência de
todo o corpus" para a "latência de um único arquivo" — útil para
consumidores de IDE / CI que desejam renderizar os primeiros problemas
enquanto arquivos posteriores ainda estão sendo analisados.

Consequência: **a ordem não é ordenada por arquivo**. A ordem no
streaming segue a conclusão das threads trabalhadoras, o que é não
determinístico sob paralelismo rayon. A identidade estável de esquema de
um diagnóstico é `(rule, file, line, column)` — consumidores que
precisam de uma lista ordenada devem ordenar posteriormente por essas
chaves.

Quando qualquer um dentre `--baseline` / `--write-baseline` / `--fix`
estiver em vigor, o executor recua para o caminho sem streaming: todo
diagnóstico é armazenado em buffer, ordenado, filtrado e emitido como um
único bloco. O esquema e o conjunto de campos são idênticos; apenas a
ordem muda.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Um documento JSON por execução, em conformidade com o esquema OASIS
SARIF 2.1.0. Usado pelo GitHub Code Scanning, Azure DevOps e pela
maioria dos agregadores de análise estática. O vocabulário de níveis é
mapeado da seguinte forma:

| Nível no Verum | Nível SARIF |
|---|---|
| error | error |
| warning | warning |
| info, hint | note |
| off | (omitido) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` seguido por um plano `1..N` e uma linha `ok` /
`not ok` por problema. Erros e avisos emitem `not ok`; info e hint
emitem `ok ... # SKIP info` para que consumidores TAP estritos não
falhem em problemas não bloqueantes. Cada `not ok` carrega um bloco de
diagnóstico YAML com a regra, nível, arquivo, linha e coluna.

### `--format github-actions` {#format-github-actions}

Uma linha de anotação de workflow por problema:
`::error file=path,line=N,col=M,title=<rule><message>`. Quebras de linha
na mensagem são codificadas como `%0A` para que mensagens de múltiplas
linhas sobrevivam ao parser de anotações orientado a linhas do GitHub.

## Atributos no código-fonte {#in-source-attributes}

Substitua para um item sem tocar em `verum.toml`. Nomes de regras em
kebab-case devem ser colocados entre aspas como literais de string (sem
aspas, `unused-import` é analisado como a subtração `unused - import`):

```verum
@allow("unused-import", reason = "necessário pela macro derive")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` é obrigatório quando `require_allow_reason = true`
(padrão na predefinição `strict`). O motivo vai para a saída de
`--format json` para que revisores vejam *por que* um lint foi
silenciado.

Escopo do atributo:

- em uma `fn` → cobre o intervalo de código-fonte da função
- em um `type` → cobre o intervalo de código-fonte da declaração de tipo
- em um `theorem`, `lemma`, `corollary` ou `axiom` → cobre o intervalo de código-fonte dessa declaração
- no nível do módulo (arquivo) → cobre todas as linhas do arquivo

## Depreciações e migração de regras {#rule-deprecations-migration}

Quando uma regra é renomeada (ou agendada para remoção), ela não
desaparece imediatamente — isso quebraria toda configuração que faz
referência a ela. Em vez disso, a regra passa para o status *Deprecated*:
ela não dispara mais seus próprios diagnósticos, mas referências a ela
(`[lint.severity]`, `@allow / @deny / @warn`, flags da CLI) continuam
funcionando durante uma versão menor (minor release) e emitem uma dica
apontando para a substituta.

O ciclo de depreciação:

1. **Marcar como depreciada.** A regra vai para o mapa auxiliar
   `DEPRECATED_RULES` com `since: "<version>"` e
   `replacement: Some(...)`. `--list-rules` a anota como:
   `[DEPRECATED — use new-name]`.
2. **Período de carência de uma versão.** Durante essa janela, ambos os
   nomes funcionam; as supressões do nome antigo ainda se aplicam aos
   disparos do novo.
3. **Remoção.** A próxima versão menor remove a entrada tanto do
   catálogo quanto do mapa de depreciadas. Configurações que ainda
   referenciam o nome antigo falham em `--validate-config`.

A lista de regras depreciadas permanece vazia até que regras sejam
renomeadas ou aposentadas por meio desse fluxo de depreciação.

## Grupos de lint {#lint-groups}

`extends` aceita as quatro predefinições integradas *e* identificadores
`verum::<group>` para famílias de regras opcionais. Use um grupo quando
quiser ativar um conjunto nomeado de regras sem enumerar cada nome em
`[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Grupos disponíveis:

| Grupo | Membros |
|---|---|
| `verum::correctness` | toda regra de nível error. O portão mínimo indispensável que captura bugs reais. |
| `verum::strict` | toda regra de segurança + verificação, mais toda regra de nível error. Nível de CI. |
| `verum::pedantic` | toda regra de nível hint. Modo de refatoração da base de código. |
| `verum::nursery` | regras experimentais (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Desligadas por padrão em todas as outras predefinições. |
| `verum::deprecated` | regras agendadas para remoção; vazio quando não há regras depreciadas. |

Execute `verum lint --list-groups` para imprimir cada grupo com suas
regras membro atuais — o registro é a fonte da verdade, portanto esse
comando sempre concorda com o que o binário realmente aplica.

## Regras personalizadas {#custom-rules}

Duas variantes: regras **regex** (varredura de texto — rápida,
aproximada, útil para capturar convenções de strings como formatos de
TODO) e regras de **padrão AST** (cientes da AST, estritamente mais
precisas — percorrem o módulo analisado de modo que não disparam sobre
substrings dentro de literais de texto ou comentários). Uma regra
fornece exatamente um entre `pattern` ou `[lint.custom.ast_match]`.

### Regras regex {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # substituição de correção automática (opcional)
```

### Regras de padrão AST {#ast-pattern-rules}

```toml
# 1. Correspondência de chamada de método: qualquer invocação `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Correspondência de chamada livre: caminho pontuado do alvo.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Correspondência de atributo: qualquer item com este @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Correspondência de bloco unsafe: qualquer bloco `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Os quatro valores de `kind` cobrem exaustivamente as formas de AST de
que a maioria das equipes precisa — chamadas de método, chamadas livres,
verificações de atributos e blocos `unsafe`. Cada regra percorre o módulo
analisado via `verum_ast.Visitor` e emite diagnósticos sob seu `name`,
de modo que os mesmos `[lint.severity]`, substituições por arquivo,
atributos `@allow(...)` e filtro `--severity` usados pelas regras
integradas se aplicam uniformemente às regras do usuário.

| Campo | Obrigatório | Significado |
|---|---|---|
| `name` | sim | nome da regra (kebab-case, sem conflitos com regras integradas) |
| `pattern` | um dentre pattern / ast_match | regex no estilo PCRE |
| `ast_match.kind` | um dentre pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | para `method_call` | o nome do método (por exemplo, `"unwrap"`); vazio corresponde a qualquer método |
| `ast_match.path` | para `call` | caminho pontuado do alvo (por exemplo, `"core.unsafe.from_raw"`); vazio corresponde a qualquer chamada livre |
| `ast_match.name` | para `attribute` | nome do atributo sem `@` (por exemplo, `"deprecated"`) |
| `message` / `description` | sim | o que exibir |
| `level` / `severity` | não | `error \| warn \| info \| hint`; padrão `warn` |
| `paths` | não | inclusões por glob |
| `exclude` | não | exclusões por glob |
| `suggestion` | não | texto de substituição para `--fix` (apenas regras regex) |

## Predefinições {#presets}

Valores integrados para `extends`. Cada predefinição preenche o mapa de
severidades a partir da tabela abaixo; entradas explícitas em
`[lint.severity]` sempre prevalecem sobre as escolhas da predefinição,
portanto `extends = "strict"` e `severity.deprecated-syntax = "warn"`
mantêm `strict` em todo lugar, exceto nessa única regra.

| Predefinição | Comportamento |
|---|---|
| `minimal` | Apenas regras de nível `Error` permanecem como error; todo o restante fica `Off`. Útil ao portar código legado para o Verum sem uma enxurrada de avisos. |
| `recommended` *(padrão)* | Cada regra mantém seu nível integrado. Comportamento padrão quando nenhuma predefinição é definida. |
| `strict` | Todo erro permanece erro; avisos de **Segurança** e **Verificação** são *promovidos a erros*; todo o restante mantém seu nível. Nível de CI. |
| `relaxed` | Erros permanecem erros; avisos → info; info → hint. Útil como um "modo de sugestões" apenas no IDE sem quebrar a compilação. |

A tabela mostra como as predefinições afetam regras comuns. Use
`verum lint --list-rules` para o catálogo completo.

| Regra | categoria | padrão | minimal | recommended | strict | relaxed |
|---|---|---|---|---|---|---|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Implementação: veja `LintPreset.level_for` no módulo `lint`.

## Pilha de precedência {#precedence-stack}

Quando `verum lint` resolve a severidade efetiva para `(rule, file, item)`,
ele aplica as regras nesta ordem — maior prioridade primeiro:

1. **Atributos no código-fonte** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` no item ou no arquivo envolvente (o menor intervalo de
   linhas correspondente vence). `@allow` descarta diagnósticos
   correspondentes antes que a consulta de severidade da configuração seja
   executada; `@deny` e `@warn` definem o nível de diagnóstico do item, a
   menos que sejam sobrescritos por uma entrada de configuração de arquivo ou
   regra.
2. **Perfil ativo** — selecionado via `--profile <name>` ou
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), mesclado sobre a
   configuração base.
3. **Substituição por arquivo** — `[lint.per_file_overrides]` (o padrão
   glob correspondente mais longo vence).
4. **Severidade por regra** — `[lint.severity]`.
5. **Listas allow / deny / warn / disable** — `[lint]` de nível superior
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Predefinição ou grupo herdado (`extends`)** — `recommended` / `strict` /
   `minimal` / `relaxed` ou `verum::<group>`.
7. **Padrão integrado** — o nível intrínseco da regra.

Entradas vazias ou não definidas passam adiante. Um `off` (ou `allow` /
`disable`) explícito suprime a regra nessa camada. Após a resolução da
severidade por regra, aplicam-se as opções de tempo de execução da CLI:
`--severity <level>` filtra a saída para diagnósticos nesse limiar ou acima
dele, `--baseline` silencia problemas na linha de base e `--deny-warnings` /
`--max-warnings <N>` controlam o código de saída.

## Superfície da CLI {#cli-surface}

Além de `--fix` e `--deny-warnings`:

```bash
verum lint --profile ci                  # perfil ativo
verum lint --explain unused-import       # documentação + exemplos de uma regra
verum lint --list-rules                  # toda regra conhecida + categoria
verum lint --list-groups                 # todo grupo de lint + regras membro
verum lint --validate-config             # validação apenas da configuração, sai com 0/não-0
verum lint --since origin/main           # apenas arquivos alterados em relação à ref
verum lint --new-only-since origin/main  # apenas novos problemas introduzidos em relação à ref
verum lint --severity error              # reportar neste nível ou superior
verum lint --format human                # saída humana sublinhada por span
verum lint --format sarif > x.sarif      # legível por máquina
verum lint --format github-actions       # anotações ::warning file=…::msg
verum lint --max-warnings 50             # falhar se os avisos excederem o orçamento
verum lint --no-cache                    # ignorar o cache de resumo por arquivo
verum lint --clean-cache                 # limpar target/lint-cache/ e sair
verum lint --watch                       # observar alterações e reexecutar o lint ao salvar
verum lint --threads 4                   # número de workers (0 = sequencial)
```

`verum lint` **não** aceita as flags `-D`, `-W`, `-A` ou `-F` — essas flags
pertencem a `verum build` para lints de compilação (como `missing_intrinsic`,
`missing_docs`, `missing_param_docs` e `doc_integrity`). Para ajustar regras
individuais do `verum lint`, use `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]` ou atributos no
código-fonte `@allow` / `@deny` / `@warn`.

### Orçamento `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Falha a execução quando mais de N avisos são emitidos (após todos os
filtros — `severity_map`, substituições por arquivo, `--severity`,
linha de base, `@allow`). Erros sempre falham independentemente de N — o
orçamento vale apenas para o conjunto de avisos.

| Invocação | Efeito |
|---|---|
| `--max-warnings 0` | Qualquer aviso falha. Equivalente a `--deny-warnings`. |
| `--max-warnings 50` | Passa enquanto avisos ≤ 50, falha quando > 50. |
| (omitido) | Sem limite. A semântica de `--deny-warnings` se aplica quando definida. |

Um portão de CI típico durante limpeza gradual:

```bash
verum lint --severity warn --max-warnings 50
```

À medida que a equipe corrige os avisos, reduza o orçamento. A
compilação falha no instante em que alguém adiciona o 51º aviso, de modo
que o limite nunca retrocede.

## Validação {#validation}

Erros de configuração devem ser úteis. O carregador valida, nesta ordem:

1. **Esquema** — toda chave reconhecida; chaves desconhecidas emitem
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Nome de regra** — toda regra referenciada deve ser uma regra
   conhecida. Erros de digitação incluem sugestões.
3. **Faixas de limites** — valores negativos ou fora da faixa são
   rejeitados.
4. **Ciclos de perfis** — ciclos de `extends` entre perfis são
   capturados com um rastreamento do ciclo.
5. **Referências de camadas** — proibições que referenciam camadas não
   declaradas emitem aviso.

`verum lint --validate-config` executa apenas o validador. O código de
saída é 0 / diferente de zero — utilizável em hooks de pre-commit e CI.

## Configurações de exemplo {#sample-configs}

### Uma biblioteca pequena — cerimônia mínima {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Uma aplicação de produção — estrita {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # caminhos quentes devem ser promovidos de nível

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Uma base de código de pesquisa — sugestões apenas no IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Veja também {#see-also}

- **[Referência → Comandos da CLI → verum lint](/pt-br/docs/reference/cli-commands#verum-lint)** — todas as flags.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)** — esquema completo do manifesto.
- **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Ferramentas → CLI](/pt-br/docs/tooling/cli)** — referência rápida.
