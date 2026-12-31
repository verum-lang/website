---
sidebar_position: 33
title: script
description: Scripting embarcado — um programa Verum hospedeiro compila e executa scripts Verum em tempo de execução, no mesmo processo, no mesmo interpretador VBC, com empacotamento tipado de valores, callbacks do hospedeiro, sessões de compilação única e mundos compartilhados.
status: partial
status_detail: "Testes de conformidade no interpretador em core-tests/script/engine cobrem Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval e a classificação de ErrorKind, além de regressões para callbacks do hospedeiro capturados e genéricos, identidade do hospedeiro e tempo de vida do manipulador Engine; o isolamento completo em sandbox e a paridade AOT nativa permanecem acompanhados separadamente."
locale: "pt-br"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/pt-br/docs/stdlib/script"
---

# `core.script` — Verum como sua própria linguagem de scripting {#core-script-verum-as-its-own-scripting-language}

**Camada:** Anel 4 (`language-services`) · **Montagem:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` permite que um programa Verum hospedeiro compile e execute scripts Verum dinamicamente em tempo de execução, no mesmo processo, no mesmo interpretador VBC em que o hospedeiro executa — sem nenhum runtime de VM secundário. Escalares (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List` e `Map` são empacotados (marshaling) recursivamente até qualquer profundidade de aninhamento através da fronteira hospedeiro/script.

Escolha `core.script` ao incorporar plugins fornecidos pelo usuário, motores de regras ou scripts de jogo/fluxo de trabalho dentro de um processo hospedeiro em Verum. Para scripts `.vr` autônomos de linha de comando executados diretamente pelo shell, veja [Modo de script](/pt-br/docs/getting-started/script-mode) e [`core.shell.script`](/pt-br/docs/stdlib/shell#script).

## Escolhendo uma API de scripting {#choosing-a-scripting-api}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Avaliação dinâmica única com globais e callbacks do hospedeiro | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Avaliação limitada por recursos com tetos de memória, combustível e relógio de parede | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Compilar uma única vez (módulo único ou multimódulo) e invocar repetidamente em um heap compartilhado | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL ou notebook com estado preservando globais compartilhadas e heap entre execuções de scripts inteiros | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Scripts CLI `.vr` autônomos executados diretamente pelo shell (sem incorporação em hospedeiro) | [Modo de script](/pt-br/docs/getting-started/script-mode), [`core.shell.script`](/pt-br/docs/stdlib/shell#script) | Executor de shebang/frontmatter, `args`, `arg`, `bootstrap`, `script_main` |

## Início rápido {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Superfície da API pública (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` reexporta seis tipos principais de `core.script.engine`:

| Tipo | Papel |
| --- | --- |
| `Engine` | Superfície hospedeira `affine` de compilar e executar (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; liberada em `Drop`) |
| `Session` | Manipulador `affine` de compilação única sobre um ou mais scripts vinculados compartilhando um heap (`call(fn_name)`; liberado em `Drop`) |
| `World` | Ambiente de avaliação persistente `affine` cuja tabela compartilhada e heap permanecem entre avaliações de scripts inteiros (`new`, `eval(source)`; liberado em `Drop`) |
| `ScriptValue` | Valor empacotado na fronteira: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Desfecho da avaliação: `Ok(ScriptValue)` ou `Err(Text)` |
| `ErrorKind` | Categoria de falha retornada por `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| Manipulador | Modelo de compilação | Tempo de vida de estado e heap | Globais / callbacks do hospedeiro | Melhor para |
|---|---|---|---|---|
| `Engine` | Compila a cada `eval` / `call` / `call_args` | Heap novo por chamada; limites definidos via `Engine.sandboxed(...)` | Oferece suporte a globais `set_*` e callbacks `register` | Avaliação única de regras, trechos não confiáveis e criação de manipuladores `Session` |
| `Session` | Compila uma vez via `Engine.load` / `link` / `link2`, invoca várias vezes com `call(fn_name)` | Heap compartilhado entre todas as invocações `call` na sessão | Herda globais e callbacks do motor do momento da criação | Plugins de laço quente, scripts multimódulo e invocações repetidas de callbacks |
| `World` | Compila cada `eval(source)` dinamicamente contra um mundo existente | Heap persistente e tabela compartilhada mantidos entre avaliações de scripts inteiros | Estado de avaliação persistente autocontido | REPLs interativos, notebooks com estado e áreas de trabalho incrementais de script |

### Métodos de `Engine`, `Session` e `World` {#engine-session-and-world-methods}

| Receptor | Método | Assinatura | Comportamento |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Cria um motor com limites padrão (permissivos) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Cria um motor com limites de recursos (`0` deixa um limite individual ilimitado) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Define uma variável global `Int` do hospedeiro legível via `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Define uma variável global `Text` do hospedeiro legível via `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Define uma variável global `Bool` do hospedeiro legível via `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Define uma variável global `Float` do hospedeiro legível via `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Empacota uma global `List` legível via `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Empacota uma global `Map` legível via `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Registra um callback do hospedeiro invocável via `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compila e executa `main` em `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Compila `source` e invoca o ponto de entrada nomeado `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Compila `source` e invoca `fn_name` com argumentos escalares posicionais |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Compila um script uma única vez em uma `Session` reutilizável |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Vincula dois scripts em uma única `Session` de heap compartilhado |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Vincula uma lista de scripts em uma única `Session` de heap compartilhado |
| `Engine` | `stdout` | `fn(&self) -> Text` | Saída padrão capturada da chamada `eval` ou `call` mais recente do motor |
| `Engine` | `last_error` | `fn(&self) -> Text` | Diagnóstico de compilação/vinculação da chamada `link` / `link2` com falha mais recente |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Categoria estruturada da falha mais recente do motor |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Invoca `fn_name` sem recompilar, compartilhando estado entre chamadas |
| `World` | `new` | `fn() -> World` | Cria um mundo de avaliação persistente vazio |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compila e executa `main` sobre o heap persistente e a tabela compartilhada do mundo |

## Exemplos práticos {#worked-examples}

### Execução em sandbox e inspeção estruturada de erros {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Limita a memória em 4 MiB, combustível em 50_000 instruções e relógio em 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Passando globais tipadas do hospedeiro e capturando `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Registrando callbacks do hospedeiro (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` aceita `fn(Int) -> Int`. Closures registradas mantêm seu ambiente capturado e argumentos genéricos léxicos (incluindo closures aninhadas); o registro preserva o valor chamável em vez de achatá-lo para um identificador simples de função.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Um callback está vinculado ao seu interpretador e módulo hospedeiro de origem. Um hospedeiro estrangeiro, um hospedeiro expirado ou uma reinicialização do hospedeiro invalida essa autoridade, e falhas de callback propagam-se de volta através da avaliação do script. Operações do motor usam manipuladores verificados pertencentes ao interpretador com uma concessão de execução exclusiva: manipuladores obsoletos e acesso reentrante a um motor ativo são recusados.

### Chamando funções nomeadas (`call` e `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Passa dados via globais do hospedeiro + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Passa argumentos escalares posicionais via call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Sessões de compilação única e multi-script (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` e `call_args` compilam o código-fonte a cada chamada. Use `load`, `link2` ou `link` para compilar uma única vez em uma `Session` cujas funções compartilham um heap entre invocações de `Session.call`. Se a vinculação falhar, inspecione `engine.last_error()` e `engine.last_error_kind()` para obter o diagnóstico de compilação/vinculação.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Script único compilado uma vez:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Dois scripts vinculados em uma única sessão compartilhada:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Lista arbitrária de scripts de plugin:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Ambientes persistentes multi-avaliação (`World.new` e `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` preserva uma tabela compartilhada de chave/valor e um heap entre chamadas separadas de `World.eval`. Um script grava valores via `script_set_int` / `script_set_text` (ou `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`), e scripts subsequentes leem esses valores de volta via `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Intrínsecas do hospedeiro no lado do script (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Scripts em execução dentro de um `Engine` ou `World` comunicam-se com o hospedeiro ou mundo compartilhado por meio das intrínsecas do lado do script declaradas em `core.intrinsics.runtime.scripting`:

| Intrínseca | Assinatura | Comportamento |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Tag de tipo dinâmica de uma global do hospedeiro/compartilhada (`0` Nil/ausente, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` outro) |
| `script_global_int` | `fn(name: Text) -> Int` | Lê uma global `Int` (`0` se ausente ou tipo incompatível) |
| `script_global_text` | `fn(name: Text) -> Text` | Lê uma global `Text` (`""` se ausente) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Lê uma global `Bool` (`false` se ausente ou tipo incompatível) |
| `script_global_float` | `fn(name: Text) -> Float` | Lê uma global `Float` (`0.0` se ausente ou tipo incompatível) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Reconstrói uma `List<T>` do hospedeiro/mundo no heap do script |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Reconstrói um `Map<K, V>` do hospedeiro/mundo no heap do script |
| `script_set_int` | `fn(name: Text, value: Int)` | Grava um `Int` na tabela de globais compartilhadas |
| `script_set_text` | `fn(name: Text, value: Text)` | Grava um `Text` na tabela de globais compartilhadas |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Grava um `Bool` na tabela de globais compartilhadas |
| `script_set_float` | `fn(name: Text, value: Float)` | Grava um `Float` na tabela de globais compartilhadas |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Compartilha uma `List<T>` na tabela de globais compartilhadas |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Compartilha um `Map<K, V>` na tabela de globais compartilhadas |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Invoca um callback `fn(Int) -> Int` registrado no hospedeiro (`0` se não registrado) |

## Gancho de compilador, comportamento nativo e fronteiras de valores {#compiler-hook-native-behavior-and-value-boundaries}

### Requisito do gancho de compilador {#compiler-hook-requirement}

`Engine` compila strings de código-fonte por meio do gancho de compilador instalado no hospedeiro (presente na CLI do Verum, no REPL e em qualquer hospedeiro que vincule `verum_compiler`) e os executa no interpretador VBC. Sem esse gancho, a avaliação do código-fonte falha com `ErrorKind.Unavailable`.

Em executáveis nativos enxutos que usam a superfície de baixo nível `core.intrinsics.runtime.scripting` diretamente, `script_engine_eval` retorna um resultado em que `script_outcome_is_ok` é `false` e `script_engine_last_error_kind` retorna `4` (`ErrorKind.Unavailable`). Resultados com falha permanecem legíveis após o motor ser liberado; libere cada resultado com `script_outcome_free` e cada motor com `script_engine_free`. Passar um manipulador expirado ou o tipo errado de manipulador dispara um erro em tempo de execução.

### Manipuladores afins e escopo de validação {#affine-handles-and-validation-scope}

`Engine`, `Session` e `World` são declarados `affine` para que cada um possua exclusivamente seu manipulador nativo e o libere deterministicamente em `Drop`. O registro de manipuladores verificados cobre atualmente `Engine`; `Session`, `World` e manipuladores brutos de resultado mantêm caminhos de ponteiro bruto que exigem tratamento disciplinado de tempo de vida.

### Empacotamento de valores e limites de capacidade {#value-marshaling-and-capability-limits}

- Callbacks do hospedeiro executam sobre o estado do interpretador hospedeiro de origem, enquanto a avaliação do script executa em seu próprio estado de interpretador; valores que atravessam a fronteira são empacotados em vez de compartilhar ponteiros brutos entre interpretadores não relacionados.
- `Engine.call_args` suporta argumentos escalares autocontidos. Passe valores `Text`, `List` e `Map` por meio de `set_text`, `set_list` e `set_map` (e leia-os no lado do script com `script_global_*`).
- A imposição de capacidades depende do ponto de entrada: o caminho de execução de resultados do motor instala sua política de capacidades (`ScriptCaps`), ao passo que sessões compiladas e mundos aninhados não herdam essa autoridade uniformemente. Reutilizar o interpretador por si só não estabelece isolamento em sandbox para código não confiável — consulte [limites de imposição de scripts](/pt-br/docs/getting-started/script-mode#enforcement-limits).
- Regressões do interpretador em [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) cobrem o invólucro `Engine`, callbacks genéricos capturados e aninhados, verificações de identidade do hospedeiro, falhas de callback e manipuladores obsoletos. Elas não estabelecem conformidade completa do módulo, isolamento de scripts não confiáveis nem paridade nativa.

## Veja também {#see-also}

- [Modo de script](/pt-br/docs/getting-started/script-mode) — scripts `.vr` autônomos com shebangs, frontmatter `// /// script` e cache endereçado por conteúdo.
- [`core.shell.script`](/pt-br/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` e `script_main` para scripts de shell de linha de comando.
- [`core.cog`](/pt-br/docs/stdlib/cog) — inspeção de arquivos `.vbca` e manifestos de cogs.
