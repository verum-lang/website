---
sidebar_position: 33
title: script
description: "Scripting embarcado — um programa Verum hospedeiro compila e executa scripts Verum em tempo de execução, no mesmo processo, no mesmo interpretador VBC."
status: partial
status_detail: "Testes de regressão do interpretador cobrem callbacks do hospedeiro capturados e genéricos, identidade do hospedeiro e tempo de vida do manipulador Engine. Session, Outcome e World mantêm caminhos legados de manipulador bruto; isso não estabelece isolamento completo em sandbox nem paridade nativa."
locale: "pt-br"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/pt-br/docs/stdlib/script"
---

# `core.script` — Verum como sua própria linguagem de scripting {#core-script-verum-as-its-own-scripting-language}

Um programa Verum hospedeiro pode compilar e executar **scripts** Verum em tempo de execução,
no mesmo processo, no mesmo interpretador VBC (Verum Bytecode) em que o próprio hospedeiro executa.

`Engine` compila o código-fonte através do gancho de compilador instalado no hospedeiro e o executa
em um interpretador. Sem esse gancho, a avaliação do código-fonte relata
`CompilerUnavailable`; executar um módulo já compilado é uma operação
separada. A incorporação nativa exige sua própria integração de compilador/runtime.

Em código nativo, o motor de baixo nível `core.intrinsics.runtime.scripting`
relata essa falha diretamente. `script_engine_eval` produz um resultado para o
qual `script_outcome_is_ok` é falso e `script_engine_last_error_kind`
no motor retorna `4` (`ErrorKind.Unavailable`). Cada resultado com falha
permanece legível após o motor ser liberado. Libere cada resultado com
`script_outcome_free` e cada motor com `script_engine_free`. Passar um
manipulador expirado ou o tipo errado de manipulador dispara um erro em tempo de execução.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Superfície da API pública {#public-api-surface}

`core.script` reexporta seis tipos principais de `core.script.engine`:

| Tipo | Papel |
|---|---|
| `Engine` | Superfície de hospedeiro afim de compilar-e-executar (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Manipulador afim de compilar-uma-vez sobre um ou mais scripts vinculados que compartilham um heap (`Session.call(fn_name)`). |
| `World` | Ambiente de avaliação persistente afim cuja tabela compartilhada e heap permanecem entre chamadas `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Valor empacotado da fronteira hospedeiro/script: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Resultado da avaliação: `Ok(ScriptValue)` ou `Err(Text)`. |
| `ErrorKind` | Categoria estruturada de falha retornada por `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Crie um motor com limites de recursos usando
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (passar `0`
deixa um limite individual ilimitado). Passe valores do hospedeiro para um script antes
de `eval` ou `call` com `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list` e `set_map`, e inspecione a saída capturada do script via
`engine.stdout()`.

## Callbacks do hospedeiro {#host-callbacks}

`Engine.register(name, callback)` aceita `fn(Int) -> Int`. Um callback mantém
seu ambiente capturado e os argumentos genéricos léxicos exigidos por seu
corpo, incluindo closures aninhadas. O registro preserva o valor chamável;
ele não transforma uma closure em um identificador de função simples.

Um callback está vinculado ao seu interpretador hospedeiro e módulo de origem. Um
hospedeiro estrangeiro, um hospedeiro expirado ou uma reinicialização do hospedeiro invalida essa autoridade. Erros
de callback propagam-se de volta através da avaliação do script. Operações do motor usam
manipuladores pertencentes ao interpretador e uma concessão exclusiva de execução: manipuladores
obsoletos e acesso reentrante a um motor ativo são recusados.

## Os três manipuladores afins {#the-three-affine-handles}

`Engine`, `Session` e `World` são declarados como `affine`. `Engine` é a
superfície de compilar-e-executar. `Session`, obtido por meio de `load`, `link` ou
`link2`, retém scripts compilados e estado compartilhado entre invocações de `Session.call`
sem recompilar. `World` fornece um ambiente de avaliação compartilhado persistente
entre chamadas de script completo `World.eval`.

Essas declarações não estabelecem, por si sós, segurança de manipuladores em tempo de execução.
O registro verificado de manipuladores cobre `Engine`; as interfaces `Session`, `World` e
de resultado usam caminhos de manipulador bruto que exigem validação separada de tempo de vida.

## Fronteiras de valor e escopo de validação {#value-boundaries-and-validation-scope}

Callbacks do hospedeiro executam contra seu estado hospedeiro de origem. A avaliação de scripts
usa seu próprio estado de interpretador; um modelo de execução compartilhado não implica
que todo valor possa cruzar heaps sem conversão.

`Engine.call_args` oferece suporte a argumentos escalares autocontidos. Argumentos `Text`, `List`
e `Map` exigem reconstrução no lado do script (ou passagem por meio dos
setters globais do hospedeiro `set_text`, `set_list` e `set_map`). Valores visíveis
através de um `World` compartilhado usam uma interface distinta e não estabelecem suporte
a argumentos posicionais compostos em `call_args`.

A aplicação de capacidades também depende do ponto de entrada. O caminho de execução de resultado
do motor instala sua política de capacidades (`ScriptCaps`); sessões compiladas
e mundos aninhados não herdam uniformemente essa autoridade. Reutilizar o
interpretador não é suficiente para estabelecer isolamento em sandbox. Veja
[limites de aplicação de scripts](/pt-br/docs/getting-started/script-mode#enforcement-limits).

Os testes de regressão de callback e manipulador do interpretador ficam em
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Eles cobrem o wrapper `Engine`, callbacks genéricos capturados e aninhados, posse
inválida de hospedeiro, falhas de callback e manipuladores obsoletos. Eles não estabelecem
conformidade completa do módulo, isolamento de scripts não confiáveis nem paridade com
incorporação nativa.

## Scripts autônomos e auxiliares de shell {#standalone-scripts-and-shell-helpers}

`core.script` incorpora a execução de scripts dentro de um programa Verum hospedeiro em execução.
Para scripts de linha de comando autônomos — arquivos `.vr` sem código repetitivo executados
com um shebang `#!/usr/bin/env verum` ou frontmatter TOML `// /// script`,
executados tanto no interpretador de Nível 0 quanto em AOT de Nível 1 com cache endereçado por conteúdo
`ScriptCache` (`~/.verum/script-cache/` e `~/.verum/script-aot-cache/`)
— veja [Modo script](/pt-br/docs/getting-started/script-mode).

Para argumentos de processo, auxiliares de saída e inicialização de permissões do frontmatter
dentro de scripts de shell (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`), use
`core.shell.script` — documentado em [core.shell](/pt-br/docs/stdlib/shell).
