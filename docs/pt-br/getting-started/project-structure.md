---
sidebar_position: 6
title: Estrutura do Projeto
description: Anatomia de um projeto Verum — arquivos, módulos, visibilidade e workspaces.
locale: "pt-br"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/pt-br/docs/getting-started/project-structure"
---

# Estrutura do Projeto {#project-structure}

Um projeto Verum é chamado de **cog**. Esta página aborda a organização, o
manifesto, o sistema de módulos e como tudo isso funciona em conjunto.

## Anatomia de um cog {#anatomy-of-a-cog}

Após `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # manifesto do pacote (também aceita Verum.toml)
├── README.md             # gerado automaticamente
├── .gitignore            # gerado automaticamente
├── src/
│   └── main.vr           # ponto de entrada
├── tests/
│   └── main_test.vr      # testes de integração
├── benches/              # benchmarks integrados (verum bench)
└── examples/             # exemplos executáveis
```

À medida que o projeto cresce, você organiza `src/` em módulos — arquivos `.vr`
e diretórios com `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # raiz opcional de biblioteca
├── config.vr             # módulo: my_project.config
├── handlers/             # módulo de diretório: my_project.handlers
│   ├── mod.vr            #   a raiz do módulo
│   ├── user.vr           #   submódulo: my_project.handlers.user
│   └── order.vr          #   submódulo: my_project.handlers.order
└── protocols.vr          # módulo: my_project.protocols
```

Subárvores opcionais em nível de projeto reconhecidas pelo sistema de compilação:

| Diretório     | Finalidade                                          |
|---------------|-----------------------------------------------------|
| `tests/`      | Testes de integração — um arquivo por binário       |
| `benches/`    | Benchmarks estatísticos integrados executáveis com `verum bench` |
| `examples/`   | Exemplos executáveis com `verum run examples/<name>.vr` |
| `proofs/`     | Diretório opcional para certificados de teoremas (`verum elaborate-proof` usa `<source-dir>/elaborated/*.vproof` por padrão; sobrescreva com `--output-dir`; exportação geral de provas de projetos externos não está disponível) |
| `target/`     | Artefatos de compilação (ignorados pelo git): `debug/`, `release/`, `doc/`, além de `target/.verum_cache/closure-hashes/` quando `--closure-cache` é usado. O cache padrão de verificação fica em `.verum/verify-cache` (configurável via `[verify].cache_dir`). |
| `verum.lock`  | Arquivo de trava de dependências (`Verum.lock` com inicial maiúscula também é reconhecido) |

Apenas três coisas são obrigatórias: `verum.toml`, `src/` e `main.vr` ou
`lib.vr` dentro de `src/`.

## `verum.toml` — o manifesto {#verum-toml-the-manifest}

O manifesto descreve a identidade e as dependências do cog. A CLI procura
`Verum.toml` primeiro e recorre a `verum.toml` (que `verum new` gera
atualmente). Mantenha um único manifesto por projeto.

:::info{title="Biblioteca padrão core vs. dependências externas"}
`core` (a biblioteca padrão do Verum) é pré-compilada e empacotada dentro do conjunto de ferramentas `verum` — você pode usar `mount core.*` sem baixar pacotes externos. Modelos como `verum new` ainda podem registrar `stdlib = "0.1"` em `[dependencies]` como um marcador de compatibilidade, enquanto cogs de terceiros são resolvidos por meio de versões de registro, entradas `path` locais ou coordenadas `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` e `windows_subsystem` são ativos na geração de código;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` e `panic`
# são prospectivos (controles ativos: [llvm].target_triple / --target,
# [profile.*] e [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = contagem de CPUs
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Isto espelha um `verum.toml` representativo após `verum new --profile
application`, reduzido para facilitar a leitura. O esquema completo cobre
seções adicionais para `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` e
`[verify.modules]`.

`[verify].default_strategy` aceita os nove valores `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` e
`synthesize` (qualquer outro valor falha na validação do manifesto).
`[profile.*].verification` aceita `none`, essas mesmas nove estratégias e
as grafias em minúsculas sem sublinhado `complexitytyped`,
`coherentstatic`, `coherentruntime` e `coherent` (não há nível de perfil
`assume`). Todas as treze estratégias — incluindo as grafias com
sublinhado `complexity_typed`, `coherent_static`, `coherent_runtime` e
`coherent` — além da válvula de escape auditada `assume` estão disponíveis
nos atributos `@verify(...)` / `@assume(...)` em nível de código-fonte.
(Para a política de CBGR, `[runtime].cbgr_mode` aceita `managed`,
`checked`, `mixed` ou `unsafe`, enquanto `[profile.*].cbgr_checks`
aceita `all`, `optimized`, `proven` ou `audit-points`.) Consulte
[verificação gradual](/pt-br/docs/verification/gradual-verification) para
saber o que cada estratégia faz.

Consulte [reference/verum-toml](/pt-br/docs/reference/verum-toml) para o
esquema completo e cada campo configurável.

### Perfis {#profiles}

`[language].profile` escolhe os recursos padrão de linguagem e as
configurações de verificação do projeto:

| Perfil | Blocos `unsafe` | Verificação padrão (`dev` / `release`) | Uso típico |
|--------|-----------------|----------------------------------------|------------|
| `application` (padrão) | Não permitidos | `runtime` / `runtime` | Serviços, CLIs, APIs web (seguro por padrão). |
| `systems` | Permitidos | `runtime` / `runtime` | Alocadores, drivers, FFI, código de SO e baixo nível. |
| `research` | Não permitidos | `formal` / `certified` | Tipos dependentes, provas formais, trabalho intensivo em SMT. |

Sobrescreva qualquer configuração individual em `[verify]`, `[safety]`,
`[llvm]`, `[linker]` ou `[profile.*]`.

## O sistema de módulos {#the-module-system}

### Arquivos de módulo {#module-files}

O nome do cog no manifesto determina a primeira parte de cada caminho de
módulo. Para um cog chamado `my-project`, o compilador registra `src/main.vr`
como `my_project.main` e `src/model.vr` como `my_project.model`. Renomear o
diretório do checkout deixa ambos os caminhos intactos. Um arquivo aninhado
adiciona um segmento para cada diretório. Por exemplo, `src/handlers/mod.vr`
é dono de `my_project.handlers`.

Um cog aninhado possui sua própria árvore de código-fonte. Ao compilar ou
executar um projeto, o compilador parte do arquivo de entrada resolvido e para
de coletar módulos irmãos quando atinge um diretório com seu próprio
`verum.toml` ou `Verum.toml`. Você pode manter um segundo projeto ali sem
adicionar suas funções ou seu `main` ao cog pai.

### Montando módulos {#mounting-modules}

Comece com este manifesto em um diretório vazio.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

Em `src/model.vr`, dê a outros módulos deste cog acesso ao valor da leitura.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

Em `src/main.vr`, monte a função. O tipo de `reading` vem da sua assinatura
de retorno, portanto quem chama pode usar o campo sem montar `Reading`
separadamente.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

A partir do diretório que contém o manifesto, execute `verum check` e depois
`verum run --tier interpret`. O programa imprime `42`. Remova `public(cog)`
da declaração do campo e verifique novamente. O compilador relata `E202` no
acesso ao campo porque `value` agora é privado para `my_project.model`.

### Caminhos {#paths}

| Raiz | Significado |
|------|-------------|
| `cog` | O módulo raiz do cog atual |
| `self` | O módulo atual |
| `super` | O módulo pai |

:::note{title="crate atualmente também é analisado"}
`crate` é tokenizado como o mesmo token que `cog`, portanto `crate.types.User`
e `public(crate)` são aceitos. `cog` é o nome canônico: é como a unidade é
chamada, o que os diagnósticos imprimem e o que a gramática especifica.
Escreva `cog`.
:::

### Visibilidade {#visibility}

A visibilidade pertence a cada declaração. `public` é a palavra-chave
canônica (`pub` é aceito como sinônimo); uma declaração sem marcação é privada.

O verificador de acesso de módulos usa estas regras quando um item chega até ele:

| Modificador | Acessível a partir de |
|-------------|-----------------------|
| `public` | Qualquer módulo. |
| `public(cog)` | Módulos no mesmo cog. |
| `public(super)` | Apenas o módulo pai imediato. |
| `public(in net)` | O módulo nomeado e sua subárvore. |
| `private` ou sem modificador | Apenas o módulo definidor. |
| `internal` ou `protected` | Apenas o módulo definidor no verificador atual. |

`internal` é distinto de `public(cog)`. `protected` não concede acesso a tipos
implementadores nem a submódulos por meio desta verificação. A extração de
exportações do código-fonte pode rejeitar declarações restritas antes de
verificar seu escopo; o carregamento de projeto e o acesso qualificado também
possuem limitações. Consulte
[Módulos → visibilidade](/pt-br/docs/language/modules#visibility) antes de
depender de um modificador para estabelecer uma fronteira de importação.

## Pontos de entrada {#entry-points}

Quando você passa um arquivo-fonte para `verum run --tier interpret`, o
interpretador procura `main` no módulo desse arquivo. Um arquivo irmão pode
fornecer declarações para o programa sem assumir o papel de ponto de entrada.
Para um módulo comum sem `main`, o comando relata um erro. Scripts executáveis
ainda podem usar instruções de nível superior.

- **Binários** (`verum new my-app`, padrão `--template binary`):
  compila `src/main.vr` para um executável. O ponto de entrada é `fn main()`,
  que pode ser `async`.
- **Bibliotecas** (`verum new my-lib --lib` ou `--template library`):
  compila `src/lib.vr` para um cog reutilizável.
- **Ambos**: um cog pode conter tanto `src/main.vr` quanto `src/lib.vr`.
- **Perfil de linguagem** (`[language].profile`: `application`, `systems`
  ou `research`) é ortogonal à organização entre binário e biblioteca.

Um `main.vr` mínimo:

```verum
fn main() {
    print("Hello, World!");
}
```

Um `lib.vr` mínimo:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Testes {#tests}

Os testes ficam em `tests/`. Três estilos, todos descobertos automaticamente:

```verum
// tests/arith.vr

// Teste de unidade simples — passa se e somente se não houver panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Teste baseado em propriedades — o harness gera 256 entradas aleatórias de List<Int>
// por padrão e reduz qualquer falha a um contraexemplo mínimo.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Teste parametrizado orientado por tabela — expande em add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Cada arquivo é compilado como um programa independente de nível superior; eles
compartilham as dependências do projeto, mas executam separadamente. Um arquivo
com `fn main()` e sem atributos é tratado como um único teste de arquivo inteiro
(código de saída 0 significa aprovação).

Consulte **[Ferramentas → Testes](/pt-br/docs/tooling/testing)** para o guia
completo, ou **[Ferramentas → Testes de propriedades](/pt-br/docs/tooling/property-testing)**
para conhecer o harness `@property` em profundidade.

Execute os testes:

```bash
verum test
verum test --filter "addition"             # correspondência por substring no nome
verum test --interp                        # Interpretador Nível 0 (--tier interpret)
verum test --aot                           # AOT nativo Nível 1 (--tier aot, padrão)
```

## Benchmarks {#benchmarks}

O Verum inclui um harness integrado de benchmarking estatístico (`verum bench`)
com orçamentos de aquecimento, amostragem adaptativa, relatório de outliers e
linhas de base salvas. Os benchmarks ficam em `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` descobre funções `@bench` sem argumentos e mede seu tempo
diretamente (em processo no Nível 0 com `--interp`, ou por meio de um binário
driver sintetizado no Nível 1 AOT por padrão).

Execute:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Nível 0 em processo (--tier interpret)
```

## Exemplos {#examples}

Exemplos executáveis ficam em `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Cada exemplo é um programa Verum completo (tem seu próprio `fn main`).

## Workspaces {#workspaces}

Workspaces com múltiplos cogs compartilham um arquivo de trava e um diretório
de compilação `target/`:

```
my-workspace/
├── verum.toml                 # raiz do workspace
├── verum.lock                 # trava compartilhada (Verum.lock também é reconhecido)
├── target/                    # diretório de saída compartilhado
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Manifesto do workspace:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Manifestos individuais dos membros referenciam cogs irmãos locais via `path` e
declaram versões externas explicitamente:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Consulte [tooling/build-system](/pt-br/docs/tooling/build-system) para a
semântica de compilação de workspaces e [tooling/cog-packages](/pt-br/docs/tooling/cog-packages)
para publicação.

## Trabalho em tempo de compilação — não há script de build {#compile-time-work-there-is-no-build-script}

O Verum **não possui `build.vr`**, e as duas tarefas que um script de build
costuma fazer são tratadas diretamente no código-fonte comum. Essa é uma
diferença deliberada em relação ao Cargo: um script de build é um segundo
programa, em uma segunda linguagem de convenções, cuja saída o verificador de
tipos não consegue enxergar. Ambas as substituições abaixo são verificadas
pelo mesmo compilador que verifica o restante do cog.

**Vincular uma biblioteca nativa** é declarativo — `@ffi` nomeia a biblioteca,
`extern` declara seus símbolos e a linha do vinculador é derivada do que o
módulo realmente utiliza:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Ler um ativo em tempo de compilação** é uma função `meta`. Ela é executada
durante a compilação com o contexto `BuildAssets`, que é somente leitura —
`load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`,
`asset_dirs` — e relata por meio de `CompileDiag`, de modo que um ativo
ausente seja um erro de compilação com localização no código-fonte em vez de
uma mensagem em stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` não pode escrever e não pode ler fora dos limites do projeto:
caminhos contendo `..` são recusados. Uma função `meta` que precisa emitir
código retorna um `TokenStream` — consulte
[meta/overview](/pt-br/docs/language/meta/overview).

## O diretório `target/` {#the-target-directory}

`target/` armazena todos os artefatos de compilação. A estrutura:

```
target/
├── debug/                      # saída de `verum build`
│   ├── my-project              # binário compilado (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # arquivos objeto por cog
├── release/                    # saída de `verum build --release`
├── cog-vbca/                   # arquivos (`.vbca`) de `verum cog precompile`
├── doc/                        # saída de `verum doc` (documentação HTML)
└── .verum_cache/
    └── closure-hashes/         # cache incremental de `verum verify --closure-cache`
```

É seguro excluir `target/`; ele é regenerado do zero. O cache padrão de
verificação em disco fica fora de `target/`, em `.verum/verify-cache`
(configurável via `[verify].cache_dir`) — mantê-lo acelera verificações
subsequentes.

## Padrões para ignorar arquivos {#ignore-patterns}

Um `.gitignore` mínimo:

```
target/
verum.lock              # aplicações: faça commit  |  bibliotecas: não faça commit
```

Faça commit de `verum.lock` (ou `Verum.lock`) em aplicações para manter as
compilações reproduzíveis; deixe-o de fora em bibliotecas para que os
consumidores resolvam suas próprias versões de dependências. A CLI procura
`Verum.lock` primeiro e recorre a `verum.lock`.

## Mínimo de verum.toml {#verum-toml-minimum}

O manifesto mínimo de projeto declara a identidade do cog e o perfil de linguagem:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Sem `src/main.vr`? `verum new hello` gera ambos.

## Próximos passos {#next}

- **[Olá, Mundo](/pt-br/docs/getting-started/hello-world)** — compile um
  programa executável.
- **[Tour pela Linguagem](/pt-br/docs/getting-started/tour)** — percorra os
  recursos da linguagem em 10 minutos.
- **[tooling/build-system](/pt-br/docs/tooling/build-system)** — como
  `verum build` funciona, perfis e alvos.
- **[tooling/cog-packages](/pt-br/docs/tooling/cog-packages)** — publicando e
  consumindo cogs.
- **[reference/verum-toml](/pt-br/docs/reference/verum-toml)** — cada campo do
  manifesto.
- **[language/modules](/pt-br/docs/language/modules)** — a história completa
  sobre módulos e visibilidade.
