---
sidebar_position: 12
title: "Regras de lint"
description: "Documentação do Verum: Regras de lint."
locale: "pt-br"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/pt-br/docs/reference/lint-rules"
---

# Catálogo de regras de lint {#lint-rules-catalogue}

As regras de lint agrupadas aqui se dividem em quatro categorias — **segurança** (*safety*),
**verificação** (*verification*), **desempenho** (*performance*) e **estilo** (*style*) — cada uma com um
significado distinto quando você escolhe uma predefinição (*preset*):

- A predefinição `strict` promove todo aviso (*warning*) de **segurança** e **verificação**
  a um *erro* (`error`). Portões de CI que exigem uma linha rígida de "nada passa despercebido"
  usam esta opção.
- A predefinição `relaxed` rebaixa avisos para *info* e infos para
  *hint*. Modo de sugestão amigável para IDE que nunca quebra uma compilação.
- A predefinição `recommended` (padrão) mantém cada regra em sua
  severidade nativa. O meio-termo.

Toda regra tem um nome estável em kebab-case. Esse nome é o que você passa
para `[lint.severity]`, para os atributos `@allow / @deny / @warn` e para
o filtro `--severity` — o linter nunca pede que você escreva a
mesma coisa de duas formas diferentes.

Para inspecionar ou imprimir regras a partir do próprio binário, sem sair
do terminal:

```bash
verum lint --list-rules                # listagem em ordem alfabética com categorias
verum lint --explain unused-import     # documentação completa + exemplo de uma regra
```

Para configuração, consulte **[Referência → Configuração de lint](/pt-br/docs/reference/lint-configuration)**.
Para uso da CLI, consulte **[Referência → Comandos da CLI → `verum lint`](/pt-br/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Modelo de documentação de regras"}
Cada entrada de regra abaixo segue o mesmo formato:

- Título `` ### `<rule-name>` — *<nível>* [— <categoria>] ``.
- Resumo em uma linha descrevendo o padrão de bug que a regra captura.
- Um exemplo **dispara em** (*fires-on*) — o menor trecho que aciona a regra.
- Um exemplo **silencioso em** (*silent-on*) mostrando a forma corrigida.
- Opções de configuração (quando a regra possui alguma) em `[lint.<seção>]`.
- Referências cruzadas para regras relacionadas.

Ao criar uma regra personalizada, siga o mesmo modelo — a
página de documentação gerada terá a mesma leitura que o restante do catálogo.
:::

## Verificação {#verification}

Exclusivo do Verum. Estas regras cobrem tipos de refinamento, verificação formal
e lacunas de corretude de provas que nenhum outro linter consegue expressar porque
nenhuma outra linguagem possui esta camada.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Função com parâmetros ou valor de retorno com tipo de refinamento não possui uma
anotação `@verify`. Tipos de refinamento descrevem uma obrigação; uma
função que nunca a prova está pedindo ao tempo de execução para fazer o trabalho.

```verum
// dispara
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// silencia o lint — a obrigação agora é verificada formalmente.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — baseada em AST {#redundant-refinement-hint-ast-driven}

Um predicado de refinamento que sempre resulta em `true` não acrescenta nada
além do tipo base sem refinamento — remova o `{ … }` para simplificar.

```verum
// dispara (predicado é sempre verdadeiro)
type Always is Int{ true };

// silenciado — o limite é significativo
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — baseada em AST {#empty-refinement-bound-error-ast-driven}

Um limite de refinamento **sem habitantes** — o tipo nunca pode ter
um valor. Quase sempre é um erro de copiar e colar. O diagnóstico imprime o
intervalo vazio:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Função pública recebe ou retorna um parâmetro `Int` / `Text` bruto
sem refinamento. O sistema de tipos não consegue expressar restrições de
uso, portanto todo chamador tem permissão para passar qualquer valor; bugs são
capturados apenas em tempo de execução. Desativada por padrão; ative com:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// dispara (parâmetros Int brutos)
public fn add(a: Int, b: Int) -> Int { a + b }

// silenciado — o uso é explícito no nível de tipos
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Uma função usa tipos de refinamento em qualquer posição da assinatura, mas não possui
`@verify(...)`. A obrigação no nível de tipos passa a ser verificada apenas em
tempo de execução, anulando o valor da verificação estática dos refinamentos.
Ative com:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// dispara
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// silenciado — possui @verify (qualquer estratégia)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Toda função pública deveria declarar sua estratégia de verificação —
`runtime`, `static`, `formal`, etc. O padrão é `hint` porque nem
todo projeto deseja que toda função pública seja verificada formalmente. Ative com:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Para bases de código críticas de segurança, isso transforma "você esqueceu `@verify`" em
um erro de compilação.

## Segurança {#safety}

### `parse-error` — *error* {#parse-error-error}

Metarregra. Expõe falhas do analisador sintático como um diagnóstico estruturado para que
o usuário saiba que a metade baseada em AST do pipeline de lint foi ignorada para
aquele arquivo. As regras de varredura de texto acima ainda foram executadas; os passos orientados a AST
(refinamento / capacidade / contexto / linearidade / entre arquivos)
NÃO foram, porque precisam de um `Module` analisado.

Um problema por erro do analisador sintático (o analisador pode relatar uma pequena lista
quando consegue se recuperar). O diagnóstico carrega o trecho (*span*) e a mensagem do próprio
analisador; o campo `suggestion`, quando presente, é a
dica de recuperação do analisador.

```text
// dispara — chave desbalanceada
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// silenciado — bem-formado
fn main() { let x = 1; }
```

Esta regra está sempre ativa. Ela não pode ser suprimida via
`[lint.severity]` ou `@allow` porque perder a cobertura de AST
nunca é uma escolha do usuário — isso sempre reflete um arquivo quebrado. Corrija o
erro de sintaxe para silenciá-la.

### `missing-context-decl` — *error* {#missing-context-decl-error}

A função usa um contexto (por exemplo, `Logger.info(...)`) sem uma
declaração `using [Logger]` correspondente no escopo. O tempo de execução
falharia com um pânico de contexto ausente; esta regra captura isso em tempo de lint.

```verum
// dispara — Database não declarado
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// silenciado
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Uma variável `mut` é capturada por uma closure `spawn`. Isso é um risco de
condição de corrida (*data race*) — o pai e a tarefa disparada podem ambos escrever na mesma memória.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // dispara
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Propagação de erro sem contexto — `?` relança o erro interno
sem dizer *o que estava sendo tentado*. Adicione `.context("…")` para que
a mensagem resultante seja acionável.

```verum
let bytes = fs.read("config.json")?;            // dispara
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

O resultado de uma função que retorna `Result<T, E>` (ou qualquer tipo `@must_use`)
é descartado sem inspeção. Erros desaparecem silenciosamente.

```verum
// dispara — erro é descartado
write_to_disk(&buf);

// silenciado — tratamento explícito
let _ = write_to_disk(&buf);          // descarte intencional
write_to_disk(&buf)?;                 // propagação
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Um tipo que define métodos manuais de liberação de recursos (`close()` ou
`free()`) não possui uma implementação automática de destrutor. Depender de
chamadores lembrarem de uma chamada explícita a `close()` vaza recursos em
retornos antecipados ou caminhos de erro.

O protocolo de destrutor da biblioteca padrão do Verum em `core.base.protocols`
é `Drop` (`fn drop(&mut self)`), invocado automaticamente pelo tempo de execução
quando um valor próprio sai de escopo:

```verum
// dispara — close() manual sem protocolo de destrutor
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// limpeza RAII idiomática usando core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Verificação atual por varredura de texto"}
O passo de varredura de texto de `missing-cleanup` verifica atualmente um
cabeçalho `implement Cleanup for <Type>` em vez de `implement Drop for <Type>`.
Se um tipo de recurso implementa `Drop` e ainda aciona `missing-cleanup`,
suprima na declaração com
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Uma chamada bloqueante (`recv`, `await`, `join`) sem tempo limite (*timeout*). Um par
travado pode deixar o chamador bloqueado para sempre; especifique um prazo.

```verum
let v = rx.recv();                              // dispara — bloqueia para sempre
let v = timeout(5.secs(), rx.recv_fut()).await; // silenciado
```

Não existe `recv_with_timeout`. Um `Receiver` oferece os métodos síncronos
`recv` / `try_recv` e o aguardável `recv_fut()`; o prazo vem
do combinador genérico `timeout(duration, future)` em
`core.async.timer`. (`send_timeout` existe e é a metade
assimétrica — seu próprio comentário de documentação nomeia um `recv_timeout` que nunca foi
escrito.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Uma função pública expõe `&unsafe T` em sua API. O Nível `unsafe` tem
custo zero, mas exige prova manual de segurança em cada ponto de chamada;
mantê-lo fora de superfícies públicas força a prova a viver no
código do implementador, e não no de cada consumidor.

```verum
// dispara
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// silenciado — encapsule o interior inseguro atrás de uma superfície verificada
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // O nível faz parte da REFERÊNCIA, não de um método de conversão: `&unsafe x`,
    // nunca `x.as_unsafe()` — que não é declarado em lugar nenhum e também não está
    // na gramática.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

A função declara blocos `unsafe { ... }`, mas não possui um
atributo `@cap(...)`. O sistema de capacidades do Verum torna cada
relaxamento de segurança explícito no nível de tipos; esta regra transforma essa
convenção em uma verificação estática. (Observação: `@cap(...)` ainda não está
registrado no validador de atributos do compilador e emite `W0400`; veja o
[registro de atributos](/pt-br/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // dispara

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // silenciado
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Mesma ideia para declarações FFI. Itens anotados com `@ffi(...)` ou
`@extern(...)` também devem declarar `@cap(...)` para que a capacidade da fronteira
externa permaneça rastreável.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // dispara

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // silenciado
```

### `forbidden-context` — *error* {#forbidden-context-error}

A função usa um contexto (`using [X]`) que a seção
`[lint.context_policy.modules]` do projeto proíbe no caminho do seu módulo. Desativada por
padrão; ative declarando regras:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

A correspondência mais específica vence (`"core.math.*"` vence `"core.*"`).
O diagnóstico nomeia o caminho do módulo, o contexto infrator, o glob
correspondido e o motivo:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Desempenho {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Um registro ≥ 256 bytes (padrão) é passado por valor em vez de por
referência, copiando muitos bytes por chamada.

```verum
fn render(scene: Scene) { … }         // dispara (Scene é grande)
fn render(scene: &Scene) { … }        // silenciado
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Um laço apertado com muitas desreferências de referências gerenciadas por CBGR. Cada
desreferência tem uma sobrecarga-alvo de `< 15 ns`; promover para `&checked`
(comprovada segura pelo compilador) reduz o custo a 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // dispara — &data é gerenciada
}
// após a promoção:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` sem um limite de capacidade pode crescer até esgotar a memória (OOM) sob
produção desbalanceada. Especifique um limite explicitamente.

```verum
let (tx, rx) = unbounded_channel();              // dispara
let (tx, rx) = bounded(1024);       // silenciado
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` em um valor que não é usado após este ponto — mover
teria sido gratuito. Comum ao refatorar empréstimos para fora do código.

```verum
// dispara — `name` é consumido no último uso, nenhum clone necessário
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// silenciado — a versão com movimentação é um caractere menor e mais rápida
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` remove o `.clone()` final automaticamente; a carga útil
`fix.edits` do bot carrega o intervalo exato de bytes para ações de código da LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Impõe orçamentos de custo de desreferência CBGR por módulo declarados em
`[lint.cbgr_budgets]`. Uma referência gerenciada por CBGR (`&` / `&mut`) dentro de um
módulo cujo orçamento `max_check_ns` esteja abaixo do custo efetivo por desreferência
aciona esta regra; promova referências críticas para `&checked` (comprovada pelo compilador,
0 ns) ou `&unsafe` (prova manual de segurança, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # JSON de perfil opcional

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = referências gerenciadas proibidas
```

A resolução escolhe o padrão de módulo mais específico e recorre a
`default_check_ns`. Quando `measurements` aponta para um perfil JSON
legível que segue o esquema abaixo, o `deref_ns_p99` registrado do módulo
é comparado com `max_check_ns` (disparando quando
`max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Quando `measurements` é omitido, está ausente ou é ilegível, a aplicação
usa a estimativa estática de 15 ns por desreferência (emitindo um aviso no stderr caso um
arquivo configurado falhe ao ser analisado): qualquer módulo cujo orçamento esteja abaixo de 15 ns
sinaliza estaticamente toda referência gerenciada `&` / `&mut`.

## Estilo {#style}

### `unused-import` — *warn* {#unused-import-warn}

Uma instrução `mount` cujas importações nunca são usadas no arquivo. Baseada em
AST quando o arquivo é analisado com sucesso; recorre à varredura de texto caso contrário.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Rust-ismos ou outra sintaxe obsoleta que não compila para Verum
válido ou que já foi válida e foi removida. O diagnóstico imprime a
substituição correta:

| Rust-ismo | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` separador de caminho | `.` |

Para `Box::new(x)`, aplique a alteração sugerida manualmente. Outras ocorrências,
como `Vec<T>`, possuem edições que `verum lint --fix` pode aplicar.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Um braço de `match` com um corpo vazio ou apenas `()`. Remova
o braço (deixe o curinga `_` tratá-lo) ou adicione um corpo.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Um comentário `TODO` / `FIXME` / `HACK` em código de produção (isto é, fora de
`tests/` / `benches/`). Configure a severidade ou suprima por caminho via
`[lint.severity]` ou `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Um `match` com um único braço diferente de `_`. Um `if let` é mais curto e
mais claro.

```verum
// dispara
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// preferido
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Uma expressão complexa (chamadas de método encadeadas, chamada genérica) sem uma
anotação de tipo explícita. Anotações tornam o tipo inferido
visível para quem lê o código.

### `shadow-binding` — *info* {#shadow-binding-info}

Uma vinculação `let` sombreia (*shadows*) uma vinculação de um escopo externo. Suprima
localmente com `@allow("shadow-binding")` ou ajuste a severidade em
`[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // dispara
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

O identificador não corresponde à convenção `[lint.naming]` do projeto.
Por construção: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Valores reconhecidos:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # exceções de FFI / convenção
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // dispara (fn deve ser snake_case)
type bad_type is Int;    // dispara (type deve ser PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

A linha de código-fonte excede `[lint.style].max_line_length` caracteres.
Conta *caracteres* UTF-8, não bytes. Padrão 100; defina como 0 para desativar.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

O corpo da função excede `[lint.style].max_fn_lines`. O comprimento é calculado
a partir do trecho (*span*) do item na fonte — da palavra-chave `fn` até a chave de fechamento.
Padrão 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

A função declara mais parâmetros do que `[lint.style].max_fn_params`.
Padrão 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Uma expressão `match` tem mais braços do que `[lint.style].max_match_arms`.
Percorre a AST, portanto expressões `match` aninhadas são verificadas de forma independente. Padrão 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Função ou tipo público não possui um comentário de documentação `///`. A detecção analisa
as linhas de código imediatamente acima do item, ignorando linhas em branco
e atributos `@`, até encontrar `///` (silenciado) ou qualquer outra coisa
(dispara).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // dispara

/// Retorna zero.
public fn yes_doc() -> Int { 0 }   // silenciado
```

### `architecture-violation` — *error* {#architecture-violation-error}

Um `mount` atravessa uma fronteira de camada (ausente em `allow_imports`) ou
corresponde a uma proibição explícita (*ban*). Desativada por padrão; ative declarando camadas
e/ou proibições:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Resolução de camadas: vence a correspondência de prefixo de segmento superior mais específica.
Resolução de proibições: uma chave como `"core.crypto"` cobre `core.crypto` e
todo caminho aninhado sob ela (`core.crypto.sign`, …); padrões glob
também funcionam (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Uma metarregra que cobre toda entrada escrita pelo usuário em `[[lint.custom]]`
que usa o bloco `[lint.custom.ast_match]` em vez de um `pattern` regex.
Cada regra de usuário emite diagnósticos sob seu próprio `name` e
participa do fluxo padrão de severidade (`[lint.severity]`,
sobrescritas por arquivo, `@allow(...)` no código-fonte, filtro `--severity`).

O combinador de AST expõe quatro formas — cobertura exaustiva dos
padrões que a maioria das equipes deseja expressar sem escrever um passo em Rust:

| `kind` | Seletores | Dispara em |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | chamadas `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | chamadas livres com caminho pontuado (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | itens anotados com `@attr` |
| `unsafe_block` | (nenhum) | todo bloco `unsafe { … }` |

Exemplo prático:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Regras de padrão de AST são estritamente mais precisas do que regras regex — elas
percorrem o módulo analisado via `verum_ast.Visitor`, portanto não
disparam em texto dentro de literais de string ou comentários. O esquema completo está
documentado em
[`[[lint.custom]]` · Regras de padrão de AST](/pt-br/docs/reference/lint-configuration#ast-pattern-rules).

## Regras entre arquivos {#cross-file-rules}

Estas regras operam sobre o corpus montado, não um arquivo por
vez. Elas rodam na fase pós-agregação após todo passo por arquivo
ter sido executado, portanto enxergam o grafo completo de `mount` + o conjunto completo de
símbolos públicos + o código-fonte de cada arquivo. Úteis para regras que
exigem uma visão de todo o projeto: detecção de ciclos, busca de código morto,
consistência da API pública.

### `circular-import` — *error* {#circular-import-error}

Busca em profundidade (DFS) sobre o grafo de `mount`; relata cada ciclo uma vez em seu nó de
entrada, com a cadeia completa na mensagem (`a → b → c → a`).
Dispara apenas em ciclos inteiramente dentro do corpus — `mount-cycle-via-stdlib`
captura a variante mais difícil em que o ciclo é disfarçado através de uma
reexportação da biblioteca padrão.

```verum
// dispara — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a depende de b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // e b depende de a — ciclo
public fn from_b() { a.from_a(); }
```

Correção padrão: extraia os tipos compartilhados para um terceiro módulo folha
que ambos possam montar.

### `orphan-module` — *hint* {#orphan-module-hint}

Um arquivo `.vr` sob `src/` que nenhum outro arquivo monta. Ignora
convenções de ponto de entrada (`main.vr` / `lib.vr` / `mod.vr`) e qualquer
arquivo cujo nome pontuado tenha um prefixo que já esteja montado —
`mount foo` cobre `foo.bar` implicitamente.

### `dead-module` — *hint* {#dead-module-hint}

Um arquivo não é alcançável a partir de nenhum ponto de entrada ao longo do grafo de `mount`.
Difere de `orphan-module`: `orphan-module` é *"ninguém o monta"*;
`dead-module` é *"nenhuma cadeia de mounts a partir de um ponto de entrada o alcança"* —
um arquivo pode estar montado e inalcançável quando a própria cadeia está morta.

### `unused-public` — *hint* — opcional {#unused-public-hint-opt-in}

Símbolo público cujo nome não aparece como um identificador isolado
em nenhum outro arquivo. Heurística — renomeações qualificadas e uso
reflexivo estão fora de escopo; desativada por padrão para evitar relatos incômodos em
projetos de biblioteca cujos consumidores vivem fora do workspace. Ative
via:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Símbolo não público sem chamadores no seu próprio arquivo. Complementa
`unused-public`; juntos cobrem código morto em ambos os lados da
fronteira de visibilidade. Ignora `main` / `init` / `_start` —
pontos de entrada em tempo de execução são referenciados externamente.

```verum
// dispara — helper é privado e nunca é chamado
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// silenciado — main chama helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Use `@allow("unused-private")` na declaração quando o símbolo
for mantido intencionalmente para uso futuro; a regra permanece quieta
para aquele item específico sem se desativar no restante do arquivo.

### `inconsistent-public-doc` — *hint* — opcional {#inconsistent-public-doc-hint-opt-in}

Um módulo exporta K símbolos públicos, e M deles possuem comentários de documentação
`///`. Dispara quando 0 < M < K — o caso de inconsistência. Tudo ou
nada é deixado em paz (alguns módulos legitimamente não precisam de documentação;
essa escolha é do usuário). Ative via:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Um arquivo do corpus do usuário monta um caminho da biblioteca padrão (`core.X`, ou o legado
`stdlib.X`) cujo primeiro segmento após o prefixo se sobrepõe a um
namespace de usuário de nível superior. Captura o ciclo de ida e volta que
`circular-import` deixa passar porque a biblioteca padrão é uma caixa-preta
do ponto de vista do linter. Falsos positivos são raros, mas possíveis —
suprima com `@allow("mount-cycle-via-stdlib")` quando o caminho
for um encaminhamento legítimo de um nome diferente.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

A assinatura de um símbolo público menciona `&unsafe` ou `unsafe fn`.
Captura vazamento não intencional de superfície insegura na fronteira de API
pública do projeto. A varredura da assinatura ocorre no nível de texto sobre o
código-fonte da declaração; a taxa de falsos positivos é baixa porque
esses tokens essencialmente nunca aparecem em código seguro.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Um passo de verificação orientado a AST (`BoolEqInConjunctionPass` em
`lint_engine.rs`) que sinaliza verificações de igualdade booleana dentro de
conjunções lógicas (por exemplo, `flag == true && ...` ou `a == false && ...`)
em que um predicado booleano direto ou uma negação é mais claro e evita
codificação SMT redundante.

## Referência cruzada de severidade e categoria {#severity-category-cross-reference}

| Regra | Cat. | Padrão | Implementação |
|------|------|---------|----------------|
| `missing-context-decl` | segurança | error | varredura de texto |
| `deprecated-syntax` | estilo | error | varredura de texto + autocorreção |
| `mutable-capture-in-spawn` | segurança | error | varredura de texto |
| `empty-refinement-bound` | verificação | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verificação | warn | varredura de texto |
| `bool-eq-in-conjunction` | verificação | warn | **AST** (lint_engine.rs) |
| `unused-import` | estilo | warn | varredura de texto |
| `missing-error-context` | segurança | warn | varredura de texto |
| `large-copy` | desempenho | warn | varredura de texto |
| `unused-result` | segurança | warn | varredura de texto |
| `missing-cleanup` | segurança | warn | varredura de texto |
| `unbounded-channel` | desempenho | warn | varredura de texto |
| `missing-timeout` | segurança | warn | varredura de texto |
| `redundant-clone` | desempenho | warn | varredura de texto |
| `empty-match-arm` | estilo | warn | varredura de texto |
| `todo-in-code` | estilo | warn | varredura de texto |
| `unsafe-ref-in-public` | segurança | warn | varredura de texto |
| `cbgr-hotspot` | desempenho | info | varredura de texto |
| `single-variant-match` | estilo | hint | varredura de texto |
| `missing-type-annotation` | estilo | hint | varredura de texto |
| `redundant-refinement` | verificação | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verificação | warn | **AST**  |
| `verify-implied-by-refinement` | verificação | warn | **AST**  |
| `public-must-have-verify` | verificação | hint | **AST**  |
| `unsafe-without-capability` | segurança | warn | **AST**  |
| `ffi-without-capability` | segurança | warn | **AST**  |
| `forbidden-context` | segurança | error | **AST**  |
| `architecture-violation` | estilo | error | **AST**  |
| `cbgr-budget-exceeded` | desempenho | warn | **AST**  |
| `naming-convention` | estilo | warn | **AST**  |
| `max-line-length` | estilo | hint | **AST**  |
| `max-fn-lines` | estilo | hint | **AST**  |
| `max-fn-params` | estilo | hint | **AST**  |
| `max-match-arms` | estilo | hint | **AST**  |
| `public-must-have-doc` | estilo | hint | **AST**  |
| `circular-import` | estilo | error | **AST** (corpus) |
| `orphan-module` | estilo | hint | **AST** (corpus) |
| `unused-public` | estilo | hint | **AST** (corpus, opcional) |
| `unused-private` | estilo | hint | **AST** (corpus) |
| `dead-module` | estilo | hint | **AST** (corpus) |
| `inconsistent-public-doc` | estilo | hint | **AST** (corpus, opcional) |
| `mount-cycle-via-stdlib` | estilo | warn | **AST** (corpus) |
| `pub-exports-unsafe` | segurança | warn | varredura de texto |
| `parse-error` | segurança | error | metarregra do analisador |
| `custom-ast-rule` | estilo | warn | **AST** (criada pelo usuário) |
| `shadow-binding` | estilo | info | varredura de texto |

Regras orientadas a AST (construídas sobre `verum_ast.Visitor`) têm zero falsos positivos
em seu escopo — `redundant-refinement` não pode ser enganada por um
`{ true }` dentro de um literal de string ou comentário, como aconteceria com uma regra
de varredura de texto. Os dois motores se complementam: regras de AST leem
*estrutura*, regras de varredura de texto leem *strings*, e cada um é a ferramenta
certa para um formato de evidência.

## Famílias de lint internas do compilador {#compiler-internal-lint-families}

As regras autônomas de `verum lint` acima usam identificadores em **kebab-case**
e são enumeradas por `verum lint --list-rules`. Um conjunto separado de
lints internos do compilador (definido em `verum_compiler::lint`) dispara
durante a compilação (`verum build`) para capturar desvios nos subsistemas de
intrínsecos, metaprogramação em estágios (*staged-meta*) e biblioteca padrão.
Estes usam identificadores em **snake_case** e códigos `Wxxxx` / `Exxxx` extraídos de
três faixas:

* `09xx` — diagnósticos de chamadas intrínsecas (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — diagnósticos de avaliação de metaprogramação em estágios (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — riscos na API da stdlib (`W0505` / `E0500`).

Em `verum build`, `-D <name>`, `-W <name>`, `-A <name>` e `-F <name>`
configuram os lints de compilação aceitos por `verum_compiler::lint::LintConfig`
(todas as regras `intrinsic_*` / `missing_intrinsic`, `missing_docs`,
`missing_param_docs`, `doc_integrity` e `warnings`). Essas
famílias internas do compilador são distintas do catálogo de `verum lint`
e não aparecem em `verum lint --list-rules`.

### `intrinsic_*` — diagnósticos de chamadas intrínsecas {#intrinsic-intrinsic-call-diagnostics}

Dispara quando uma função anotada com `@intrinsic("name")` é referenciada
de uma forma que não corresponde ao formato do registro.

| Regra                        | Padrão | Código Warn / Error | Dispara em                                                                 |
|------------------------------|--------|---------------------|----------------------------------------------------------------------------|
| `missing_intrinsic`          | warn   | `W0901` / `E0901`   | Referência a um `@intrinsic("name")` cuja entrada no registro está ausente. |
| `intrinsic_arg_count`        | error  | `W0900` / `E0902`   | Número errado de argumentos em um ponto de chamada de intrínseco registrado. |
| `intrinsic_arg_type`         | error  | `W0900` / `E0903`   | Tipo de argumento errado — a verificação de tipos de intrínseco rejeitou o formato da chamada. |
| `intrinsic_protocol_bound`   | error  | `W0900` / `E0904`   | Tipo do argumento falha no limite de protocolo do intrínseco (ex.: `Add` para `+`). |
| `intrinsic_platform`         | error  | `W0900` / `E0905`   | O intrínseco não está disponível na plataforma-alvo atual.                 |
| `intrinsic_const_eval`       | error  | `W0900` / `E0906`   | Chamada de intrínseco avaliada com `@const` divergiu ou produziu um erro tipado. |
| `intrinsic_deprecated`       | warn   | `W0902` / `E0900`   | Referência a um intrínseco registrado, mas obsoleto; sugere a substituição. |
| `intrinsic_unstable`         | warn   | `W0903` / `E0900`   | Referência a um intrínseco instável; promover para allow desativa o aviso. |

### Diagnósticos de metaprogramação em estágios {#staged-meta-diagnostics}

Dispara a partir do avaliador de metaprogramação em estágios (passos de avaliação em tempo de
`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg`) quando a disciplina de estágios
é violada.

| Regra                   | Padrão | Código Warn / Error | Dispara em                                                                                              |
|-------------------------|--------|---------------------|---------------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error  | `W1000` / `E1001`   | `quote { ... }` em uma função `meta` / `meta(N)` gera código para o estágio errado (o Estágio N deve gerar o Estágio N−1). |
| `cross_stage_call`      | error  | `W1000` / `E1002`   | Função `meta` de estágio superior chama diretamente uma função de estágio inferior em vez de gerar código que a chame. |
| `stage_overflow`        | error  | `W1000` / `E1003`   | Função declara um estágio que excede `max_stage_level` configurado em `Verum.toml`.                    |
| `cyclic_stage`          | error  | `W1000` / `E1004`   | Grafo de chamadas de estágios entre funções `meta` contém um ciclo (não terminaria em tempo de compilação). |
| `invalid_stage_escape`  | error  | `W1000` / `E1005`   | Escape de estágio `$(stage N){ expr }` (ou `lift(expr)`) especifica um estágio inválido ou sem vínculo. |
| `unused_stage`          | warn   | `W1001` / `E1000`   | Uma função `meta(N)` é definida, mas nunca invocada durante a compilação.                               |
| `stage_downgrade`       | warn   | `W1002` / `E1000`   | Uma função `meta(N)` gera código apenas para o Estágio N−2 ou inferior e pode ser rebaixada para um estágio menor. |

### Riscos na API da stdlib {#stdlib-api-hazards}

| Regra             | Padrão | Código Warn / Error | Dispara em                                                                                                       |
|-------------------|--------|---------------------|------------------------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn   | `W0505` / `E0500`   | `Map.get(key)` usado onde `Map.get_or(key, default)` ou correspondência de padrões no retorno `Maybe` é o idioma recomendado. |

## Como controlar a severidade das regras {#how-to-control-rule-severity}

Três formas, da mais granular à mais abrangente:

```toml
# 1. Por regra, pelo nome (mais precisa)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Por predefinição
[lint]
extends = "strict"           # promove avisos de segurança/verificação para erros

# 3. Por categoria — implícito através da tabela de predefinições acima.
```

Além do controle no ponto de chamada dentro do próprio código-fonte — nomes de regras em
kebab-case devem ser colocados entre aspas como literais de string (sem aspas,
`unused-import` é analisado como subtração). O trecho de código mais específico vence
em caso de sobreposição, e `@allow` suprime diagnósticos correspondentes antes da
consulta à severidade configurada:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* reativa verificação mais rigorosa para este tipo */ };
```

O nome da regra passado para `@allow` / `@deny` / `@warn` é o mesmo
identificador em kebab-case mostrado em `verum lint --list-rules`.

## Veja também {#see-also}

- **[Referência → Configuração de lint](/pt-br/docs/reference/lint-configuration)** — esquema completo.
- **[Referência → Comandos da CLI → `verum lint`](/pt-br/docs/reference/cli-commands#verum-lint)** — flags.
- **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
