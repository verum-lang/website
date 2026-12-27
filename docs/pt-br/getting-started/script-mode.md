---
sidebar_position: 7
title: "Modo de script"
description: "Scripts Verum em arquivo único sem código repetitivo, avaliação inline, prelúdio sob demanda, propagação de código de saída, permissões granulares e execução em interpretador ou AOT nativo."
locale: "pt-br"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/pt-br/docs/getting-started/script-mode"
---

# Modo de script {#script-mode}

Scripts Verum são arquivos `.vr` únicos com instruções no nível superior.
Eles utilizam todo o sistema de tipos, o modelo de memória e a biblioteca padrão
da linguagem sem necessidade de um `verum.toml`, de um `fn main()` explícito ou
de declarações `mount` repetitivas.

Esta página documenta o que o modo de script suporta, como escrever e executar
scripts Verum e o contrato imposto pelo analisador sintático, pela CLI e pelo
runtime.

---

## Início rápido {#quick-start}

Salve este arquivo autônomo como `squares.vr` e execute-o diretamente com
`verum run squares.vr` — nenhum manifesto `Verum.toml` é necessário:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Forma do código-fonte e backend de execução {#two-execution-roles-three-invocation-modes}

Verum distingue dois **papéis** que um código-fonte `.vr` pode desempenhar:

- Uma **aplicação Verum** declara `fn main()` e não possui cabeçalho de script.
  Ela é executada no interpretador (`verum run file.vr`) ou compilada para um
  binário nativo (`verum run --aot file.vr` / `verum build file.vr`).

- Um **script Verum** começa com um shebang `#!` no byte 0 (tolerante a BOM
  UTF-8) ou com um bloco de metadados inline `// /// script` no estilo PEP-723.
  As instruções no nível superior são executadas na ordem do código-fonte por
  meio de um wrapper de entrada sintetizado. Um script também pode declarar
  `fn main()` sem instruções no nível superior quando um executável com shebang
  preferir uma função de entrada explícita.

O backend de execução seleciona se essa entrada roda no interpretador VBC
(Nível 0) ou como um binário nativo compilado (Nível 1 AOT):

| Backend | Forma do código-fonte | Invocação | Sinal |
|---|---|---|---|
| **Interpretador** | Aplicação | `verum run file.vr [-- args…]` | `fn main()` (síncrona ou assíncrona) |
| **AOT** | Aplicação | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interpretador** | Script | `verum file.vr [args…]` *ou* `./file.vr` | Shebang `#!` no byte 0 |
| **Interpretador** | Script | `verum run [--interp] file.vr [-- args…]` | `#!` ou `// /// script` |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | `#!` ou `// /// script` |
| **Binário autônomo** | Script | `verum build file.vr` | `#!` ou `// /// script` |
| **Inline / Stdin** | Script | `verum -e '<code_or_expr>'` / `verum -` | Modo de script implícito |
| **Watch** | Script | `verum watch file.vr [--aot] [--clear] [-- args…]` | Reexecuta ao salvar |

Um arquivo `.vr` sem shebang não pode usar a forma abreviada direta `verum file.vr`;
invocá-lo diretamente imprime um aviso direto de recuperação:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Seu primeiro script {#your-first-script}

Salve este conteúdo como `hello.vr` e torne-o executável:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # execução via shebang do SO
verum hello.vr              # invocação direta (Nível 0, VBC em cache)
verum run --aot hello.vr    # binário nativo (Nível 1, AOT em cache com execve)
verum build hello.vr        # executável nativo autônomo
```

(`-o <FILE>` em `verum build` é reservado para emissões finais com
`--emit-obj` ou `--emit-asm`; compilar um executável nativo autônomo
grava no caminho de saída padrão impresso por `verum build`.)

O bytecode compilado é armazenado em cache em `~/.verum/script-cache/`
(comprimido com LZ4 e remoção automática por LRU) e os binários nativos
compilados são armazenados em cache em `~/.verum/script-aot-cache/`. Ambos os
caches calculam o hash do código-fonte de entrada, da identidade do compilador,
das flags de execução, da política de permissões, dos recursos da linguagem, do
resumo da biblioteca padrão embutida e de cada dependência local transitiva.

---

## Avaliação inline e entrada padrão (stdin) {#inline-eval-and-stdin}

Para comandos rápidos de uma linha e pipelines de shell, passe o código
diretamente com `-e` / `--eval` ou envie o código-fonte via `-`:

```bash
verum -e '21 * 2'                        # expressões puras imprimem automaticamente: 42
verum -e 'let x = 21; print(x * 2)'      # scripts com múltiplas instruções rodam literalmente
echo 'print(f"sum={6 * 7}");' | verum -  # lê o script a partir da entrada padrão
```

As invocações inline `-e` e `-` executam em memória sem criar arquivos
temporários nem poluir o cache de scripts em disco, e relatam números de linha
exatos baseados em 1 sob `<eval>` ou `<stdin>`, independentemente de o diretório
de trabalho atual conter um `verum.toml`.

---

## Prelúdio de script sob demanda sem código repetitivo {#script-prelude}

Scripts não precisam de declarações `mount` repetitivas para tarefas cotidianas
de automação. Quando um script referencia qualquer um dos seguintes
identificadores não vinculados, o compilador injeta automaticamente apenas as
declarações `mount` seletivas exatas que foram usadas — com sobrecarga zero
para módulos não utilizados e sem poluir a `core.prelude` de bibliotecas:

- **Processo e ambiente**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Arquivos e caminhos**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Dados, texto e shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Tempo e HTTP**: `Duration`, `Instant`, `Http1Client`

Declarações do usuário, instruções `mount` explícitas e vinculações `let` no
nível superior sempre têm precedência e sombreiam os nomes do prelúdio de forma
limpa.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Instruções no nível superior, propagação com `?` e literais `sh#` {#top-level-statements}

No modo de script, instruções e declarações misturam-se livremente na ordem do
código-fonte:

```verum
#!/usr/bin/env verum

// 1. Vinculações let e propagação de erros `?` no nível superior (Result ou Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Literais de comando shell com escape POSIX automático em ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Blocos defer / errdefer e unsafe no nível superior.
defer print("(cleanup ran)");

// 4. Declarações auxiliares ao lado de instruções.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **`?` no nível superior**: Funciona tanto em `Result<T, E>` quanto em
  `Maybe<T>` em scripts sem declarar um tipo de retorno. Em `Err(e)` ou `None`,
  tanto o Nível 0 quanto o Nível 1 AOT imprimem o conteúdo do erro em `stderr` e
  encerram com um código de saída diferente de zero.
- **Detecção de `await` com escopo**: Um script torna-se assíncrono apenas
  quando `await` aparece no nível superior. Um `await` aninhado dentro de um
  bloco `async { ... }`, closure ou declaração `async fn` não força o script de
  nível superior a ser assíncrono.
- **Literais de shell (`sh#"..."`)**: Cada interpolação `${expr}` sofre escape
  de shell automaticamente via `Escaper.posix` antes de construir um
  `ShellCommand`. Use `$unsafe{expr}` apenas quando estiver intercalando
  sintaxe shell confiável de forma intencional.

---

## Códigos de saída {#exit-codes}

O valor final de um script controla o status de saída do processo de forma
idêntica no Nível 0 e no Nível 1 AOT:

### Regra 1 — `Int` final torna-se o código de saída {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### Regra 2 — `Bool` final segue a convenção Unix {#rule-2-tail-bool-follows-unix-convention}

`true` sai com `0` (sucesso); `false` sai com `1` (falha):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Regra 3 — qualquer outro valor sai com `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text` e valores estruturados saem com `0`, a menos que
o script entre em pânico, propague uma falha via `?` ou chame `exit(code)`.

---

## Metadados inline (`// /// script`) e `[profile]` {#frontmatter}

Scripts podem embutir metadados TOML dentro de comentários de linha
`// /// script` … `// ///` imediatamente após o shebang opcional (ou no topo de
um arquivo sem shebang):

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Campos reconhecidos:

- `verum`: Requisito de versão mínima da toolchain Verum (especificação semver,
  verificada antes da execução).
- `dependencies`: Dependências de cog inline em formato curto (`"json@1"`) ou
  tabelas em formato longo (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Dependências locais `path` também são resolvidas automaticamente por
  `verum lsp` para hover, autocompletar, diagnósticos e ir para definição.
- `permissions`: Concessões granulares de capacidades impostas pelo runtime.
- `edition`: String da edição da linguagem (informativa).
- `[profile]`: Padrões de execução por script (`tier = 0 | 1`, `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`). Definir
  `tier = 1` seleciona automaticamente a execução em Nível 1 AOT em cache sem
  precisar passar `--aot`.
- `[run]`: Padrões de tempo de execução, incluindo `default-permissions = [...]`,
  mesclados em conjunto com `permissions` e as flags `--allow` da CLI.

---

## Modo watch {#watch-mode}

Use `verum watch` para reexecutar automaticamente um script autônomo sempre que
seu arquivo ou arquivos `.vr` irmãos forem alterados:

```bash
verum watch deploy.vr --clear               # interpretador Nível 0
verum watch bench.vr --aot -- --iterations 5 # Nível 1 AOT com argumentos repassados
```

---

## Por que escrever scripts em uma linguagem verificada {#why-scripts-in-a-verified-language}

Scripts Verum herdam as mesmas garantias das aplicações compiladas:

- **Tipos de refinamento**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  é verificado antes de o script realizar E/S.
- **Segurança de memória**: O CBGR em três níveis (**Referências Geracionais
  Baseadas em Capacidades**) protege referências padrão `&T` com um orçamento
  de verificação `< 15 ns`, enquanto `&checked T` é verificado estaticamente
  como seguro com sobrecarga de `0 ns`.
- **Propriedades computacionais e contextos explícitos**: Propriedades em tempo
  de compilação (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) e contextos de
  dependência explícitos `using [...]` funcionam de forma idêntica em scripts e
  binários.
- **Biblioteca padrão completa**: JSON, TOML, HTTP, SQLite, regex, glob, DSLs
  de shell e berçários (nurseries) de concorrência estruturada estão disponíveis
  prontos para uso.
- **O mesmo verificador formal**: Adicione `@verify(formal)` a uma função dentro
  de um script e o mesmo pipeline de verificação que audita uma biblioteca
  verifica os contratos do script.

---

## Isolamento de scripts em sandbox com permissões {#sandboxing-scripts-with-permissions}

A CLI impõe concessões explícitas de permissões em gates de runtime e nativos.
Um código-fonte sem `permissions` no frontmatter nem flags de permissão na CLI
mantém execução irrestrita. `permissions = []`, `default-permissions = []` ou
`--deny-all` explícitos instalam uma política de negação total com zero
concessões.

### Declaração de concessões {#declaring-grants}

Cada concessão possui um **tipo** e uma **lista de alvos** opcional separada por
vírgulas:

| Tipo | Significado | Aceita alvo |
|---|---|---|
| `fs:read` | Ler arquivos e metadados | Sim (`fs:read=./data`) — prefixo de caminho com normalização léxica de `..` |
| `fs:write` | Gravar, criar, renomear ou remover arquivos | Sim (`fs:write=./out`) — separado de `fs:read` |
| `net` | Conexões TCP/UDP/HTTP de saída e escuta | Sim (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Ler, enumerar (`env.vars()`) e modificar variáveis de ambiente | Sim (`env=PATH,APP_MODE`) |
| `run` | Gerar subprocessos e comandos de shell | Sim (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Fronteiras FFI brutas / syscalls | Sim (nome do símbolo) |
| `time` | Mutação privilegiada do relógio | Não (apenas abrangente) |
| `random` | Semeadura de CSPRNG do host | Não (apenas abrangente) |

Concessões de sistema de arquivos impõem separação estrita entre leitura e
gravação e normalização léxica de caminhos: conceder `fs:read=./data` permite
ler `./data/file.txt`, nega a gravação em `./data/file.txt` e bloqueia escapes
por travessia como `./data/../secret.txt`. Concessões de ambiente filtram a
enumeração `env.vars()` e controlam tanto leituras (`var`, `var_opt`) quanto
modificações (`set_var`, `remove_var`).

### Sobrescritas via CLI {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # adiciona uma concessão somente leitura por prefixo
verum run --allow=env=APP_MODE script.vr      # concede uma única chave de ambiente
verum run --deny-all script.vr                # nega todas as concessões
verum run --allow-all script.vr               # concede todos os escopos
verum script.vr                               # usa a política do frontmatter
```

Flags `--allow` da CLI complementam as concessões do frontmatter. `--deny-all`
e `--allow-all` são sobrescritas mutuamente exclusivas. O modo de permissão e
as concessões são misturados nas chaves de cache de VBC e AOT para que uma
execução restrita nunca reutilize uma entrada de cache irrestrita.

### Aplicação: o mesmo modelo de política entre os níveis {#enforcement-same-policy-model-across-tiers}

* **Interpretador (Nível 0)**: Um `PermissionRouter` verifica tanto políticas
  baseadas em hash (`PermissionAssert` / syscall bruta) quanto políticas
  estruturadas por string de alvo (`check_target`) por trás de um cache de
  caminho quente `(scope, target_id)`. Operações negadas de sistema de arquivos,
  rede e shell retornam erros tipados `PermissionDenied`; verificações negadas
  de ambiente ou syscalls brutas disparam um pânico de permissão negada.

* **AOT (Nível 1)**: A política resolvida é incorporada diretamente no binário
  nativo em tempo de compilação. Locais `PermissionAssert` permitidos
  incondicionalmente são eliminados por completo; locais negados são rebaixados
  para um aborto de erro incondicional; concessões específicas de alvo são
  rebaixadas para verificações compactas de `target-id`.

### Limites da aplicação {#enforcement-limits}

As permissões de script são uma camada de capacidades do runtime da linguagem,
não um contêiner em nível de sistema operacional nem uma sandbox de kernel.
Símbolos FFI brutos não classificados fora da tabela de fronteira do runtime
contornam o gate de FFI, e os escopos `Memory` e `Cryptography` permanecem
abertos por padrão. Caminhos de execução de `Engine` embutido, `Session`
compilada e `World` aninhado gerenciam a herança de capacidades de forma
independente. Para código não confiável, combine as permissões de script Verum
com isolamento em nível de sistema operacional (contêineres, seccomp ou perfis
de sandbox do macOS).

### Contrato de formato de transmissão {#wire-format-contract}

O interpretador e o backend nativo compartilham um mapeamento estável de tags de
bytes para `PermissionAssert`:

| Byte | Escopo |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Bytes desconhecidos (`>= 11`) colapsam para `Syscall` para que locais de
chamada malformados falhem de forma fechada sob controle mais rigoroso.

---

## O contrato {#the-contract}

1. **Sinal explícito de script**: Um shebang `#!` no byte 0 (tolerante a BOM),
   um bloco de frontmatter inline `// /// script` ou o modo explícito
   inline/stdin (`verum -e` / `verum -`) ativa a análise sintática de script.
2. **Separação limpa das aplicações**: Módulos de biblioteca e aplicação sem
   cabeçalho de script permanecem inalterados com sobrecarga zero de wrapper.
3. **Paridade entre níveis**: O interpretador (Nível 0) e o AOT nativo
   (Nível 1) concordam quanto à resolução do ponto de entrada, códigos de saída,
   tratamento de erros com `?` no nível superior, escape de `sh#` e invalidação
   de cache.
