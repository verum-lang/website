---
sidebar_position: 14
title: Sistema de Contextos
description: "Documentação do Verum: Sistema de Contextos."
locale: "pt-br"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/pt-br/docs/language/context-system"
---

# Sistema de Contextos {#context-system}

O sistema de contextos substitui o estado ambiente — globais, variáveis
locais de thread, singletons, injeção de dependência "mágica" — por
capacidades tipadas e declaradas explicitamente.

## Dois níveis {#two-levels}

Verum oferece dois mecanismos complementares de DI.

:::info{title="Quais contextos já existem"}
Um contexto precisa ser **declarado** antes que `using [...]` o aceite —
caso contrário, ocorre `error<E605>: undefined context`.

Os dez que você usará no código comum são `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`
(todos em `core/context/standard.vr`) e `Random`
(`core/context/random.vr`). Consulte
[stdlib → context](/pt-br/docs/stdlib/context#the-10-standard-contexts).

**Outros contextos estão disponíveis.** Liste suas declarações com:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Trinta e quatro declarações distribuídas em dez arquivos. Além dos dez contextos
padrão de tempo de execução (incluindo `context type Logger is protocol` em
`core/base/log.vr` ao lado de `context Logger` em
`core/context/standard.vr`): quatorze contextos em tempo de compilação em
`core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`,
`Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`,
`BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`,
`SourceMap` — três para autodiff (`AutodiffContext`, `GradientTape`,
`GradientAccumulation`), dois para trabalho distribuído (`RdmaContext`,
`Supervision`), além de `PrecisionMode`, `ComputeDevice`,
`AllocationContext` e `Benchmark`. Só declare o seu próprio após
conferir essa lista.

Todo outro nome que você encontrar nestas páginas — `IO`, `Http`, `Store`,
`Network` e afins — é um contexto **que o próprio exemplo declara para
si**. Eles são ilustrativos, não fornecidos pela biblioteca padrão: escrever `using [Http]`
sem um `context Http { ... }` em escopo é um erro. Declarar um leva
uma única linha:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Observe também que `IO` é um nome de contexto nesses exemplos, não a
propriedade computacional `IO`. Propriedades (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) são inferidas pelo compilador e nunca aparecem em
uma cláusula `using`.
:::

### Nível 1: `@injectable` estático {#level-1-static-injectable}

Injeção de dependências em tempo de compilação com custo zero em tempo de execução.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

A expressão `inject Logger` é resolvida em tempo de compilação. O
compilador percorre o grafo do injetor, conecta instâncias singleton /
de requisição / transientes por escopo e entrega à `process` o
`&Logger` já construído.

### Nível 2: `provide` / `using` dinâmico {#level-2-dynamic-provide-using}

Uma função declara suas dependências de tempo de execução com `using`. Um chamador seleciona
a implementação com `provide`. Para um protocolo de contexto, o valor
fornecido deve implementar esse protocolo. Um provedor genérico pode estabelecer isso
por meio de sua restrição declarada.

Um contexto pode declarar uma operação com `unsafe fn`. Chamá-la ou tomá-la
como um valor de função exige um bloco `unsafe` ou um corpo de função `unsafe`.
Fornecer o contexto com `provide` mantém esse requisito em vigor.
Operações seguras no mesmo provedor continuam chamáveis a partir de código seguro.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Aqui a chamada interna lê de `Mirror`. Ao sair daquele bloco, a próxima chamada
lê novamente do `Local` externo. Fornecer um número ou um tipo com um
método `read` não relacionado produz um erro de compilação em `provide Store`.

Um contexto simples como `context Storage { fn read(key: Int) -> Int; }`
usa os métodos acessíveis do provedor concreto. O compilador verifica
cada método exigido contra os argumentos de tipo daquele provedor, permissões
de receptor, tipos de parâmetros e resultado e dependências declaradas.

Chamadas por meio de um alias de contexto usam os métodos selecionados em `provide`. Neste
exemplo, `lookup()` retorna `12` antes do bloco interno, `22` dentro dele e
`12` novamente depois dele. `scoped_reads()` retorna `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Um provedor pode ser uma instanciação concreta de um tipo genérico. Um método que
introduz seu próprio parâmetro de tipo, como `echo<T>(value: T) -> T`, pode
passar na verificação do código-fonte e falhar na validação de bytecode quando instalado em um contexto
simples.

Provedores têm escopo léxico. `provide Context = value;` dura até o
fim do bloco envolvente; `provide Context = value in { ... }` dura
apenas durante aquele corpo. Um provedor aninhado sombreia o valor externo, que é
restaurado na saída, inclusive em um retorno antecipado. Provedores duplicados no
mesmo escopo e nomes de contexto não declarados são rejeitados.

Uma função nomeada aninhada declara suas próprias dependências com `using [...]`
ou instala provedores dentro do seu próprio corpo. Um provedor ativo onde essa
função é declarada não passa a fazer parte do contrato dela. Chamadas usam o
provedor ativo no local de chamada.

## Escolhendo entre os dois {#choosing-between-the-two}

| Use `@injectable` estático        | Use `provide`/`using` dinâmico           |
|-----------------------------------|------------------------------------------|
| Singletons / backends bem conhecidos | Por requisição ou selecionado em tempo de execução |
| Sobrecarga zero obrigatória       | Vinculação tardia flexível aceitável     |
| Protocolos com uma única instância sensata | Protocolos com múltiplas instâncias viáveis |

Você pode misturá-los. Um contexto `Database` pode ser fornecido dinamicamente
por requisição; um contexto `Metrics` pode ser um singleton em tempo de compilação.

## Sintaxe da cláusula de contexto {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // contextos obrigatórios
fn f_neg() using [A, !Network] { /* ... */ }       // A obrigatório, Network proibido
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // condicional
fn f_tr()  using [A.readonly()] { /* ... */ }      // capacidade transformada
fn f_als() using [A as primary] { /* ... */ }      // com alias
fn f_nam() using [db: Database] { /* ... */ }      // nomeado (vínculo de identificador)
```

A gramática completa permite cinco tipos de item em uma lista de contextos:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Contextos negativos {#negative-contexts}

`!Ctx` significa "esta função não pode usar `Ctx`, e tampouco qualquer
coisa que ela chame." Uma função que declara `using [!Ctx]` e chama
outra cuja cláusula `using` inclui `Ctx` viola o contrato, e o
compilador informa isso:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="O que o compilador faz com isso"}
Isso é um **erro**, e a compilação falha. `[context] unresolved_policy`
em `Verum.toml` (ou no legado em minúsculas `verum.toml`) controla a severidade:

| `unresolved_policy` | saída    | diagnóstico | mensagem  |
|---|---|---|---|
| ausente (padrão)    | diferente de zero | erro | exibida   |
| `"error"`           | diferente de zero | erro | exibida   |
| `"warn"`            | 0        | aviso       | exibida   |
| `"allow"`           | 0        | nenhum      | silenciosa |

A exclusão também nomeia um contexto real: `using [!Databse]` é
`error<E605>: undefined context`, e não uma operação nula silenciosa, portanto um erro de digitação não pode
ser interpretado como uma garantia.
:::

Contextos negativos excluem contextos de tempo de execução declarados (como `Network` ou `Database`); eles **não** substituem a pureza em tempo de compilação. Marque funções livres de efeitos colaterais com `pure fn` (uma propriedade computacional em tempo de compilação) e use grupos negativos de contextos para proibir dependências específicas injetadas em tempo de execução:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Grupos de contextos {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Grupos são apenas listas nomeadas. Eles se compõem.

### Contextos transformados {#transformed-contexts}

Uma entrada de `using` pode chamar métodos no contexto, e o corpo da função
enxerga então o RESULTADO dessas chamadas em vez do contexto tal como foi
fornecido:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Cada segmento é um método comum no contexto, e é
literalmente assim que ele é rebaixado: o compilador busca o contexto fornecido,
chama o método nomeado nele e instala o resultado como o contexto
para o corpo. Segmentos encadeiam-se da esquerda para a direita:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Não há uma lista fixa de nomes de transformação — qualquer método que o contexto
declare pode ser usado. O significado de uma transformação fica, portanto, a cargo do
contexto que a declara: `readonly()` acima retorna um `Store` cujo
`write` é um no-op ou um panic, e a linguagem não impõe essa
promessa para você.

:::info{title="Métodos de contexto são verificados em tempo de compilação"}
Chamar um método que o contexto não declara é recusado em tempo de compilação
com `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Contextos nomeados e com alias {#named-and-aliased-contexts}

Um requisito escrito como `Database as db` ou `db: Database` vincula o
nome local `db`. Chamadas por meio desse nome usam o provedor registrado para
a declaração de contexto selecionada.

Dois aliases de uma mesma declaração endereçam o mesmo slot em tempo de execução. Para fornecer
provedores independentes simultaneamente, declare um contexto para cada papel.
Um `provide` aninhado para a mesma declaração substitui temporariamente seu
provedor e restaura o vínculo externo quando o escopo termina.

### Contextos condicionais (feature flags) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

Dentro de `using [...]`, `cfg.<flag>` é uma condição em tempo de compilação
respaldada por `[features]` em `Verum.toml`; dentro de corpos de função, use
`@cfg(feature = "...")` (consulte
[Atributos → Compilação condicional](/pt-br/docs/language/attributes#conditional-compilation-cfg)).
Compilar com `--features analytics_enabled` habilita a capacidade
condicional; sem isso, o contexto não é nem exigido nem emitido.

A condição também pode ser:

- `identifier` — uma constante em tempo de compilação.
- `cfg.identifier` — uma feature de compilação.
- `platform.linux`, `platform.windows`, etc. — plataforma de destino.
- `T: Bound` — uma condição de restrição de tipo.
- Qualquer combinação booleana destas com `&&`, `||`, `!`, `(…)`.

## Propagação através de fronteiras assíncronas {#propagation-across-async-boundaries}

Pilhas de contexto são **locais à tarefa**. Concorrência assíncrona e estruturada
as preservam:

- **`spawn`** clona a pilha de contextos do pai.
- **`.await`** preserva a pilha através da suspensão.
- **`for await`** em um gerador preserva as pilhas a cada yield.
- **`nursery`** herda as pilhas para as tarefas filhas.
- **`send`/`recv` de canal** _não_ propaga — canais são dutos de
  dados, não dutos de capacidades.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // herda Database + Logger
        primary_flow(req).await
    }
}
```

## Protocolos de contexto {#context-protocols}

Um `context protocol` é ao mesmo tempo um protocolo (tipos o implementam) e um
contexto (funções o solicitam). Esse é o papel duplo que permite que
`Logger` apareça tanto em `implement Logger for Console {}` quanto em `using
[Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

A forma equivalente de definição de tipo é `context type Clock is protocol { ... };`.
Ambas as formas preservam os mesmos parâmetros genéricos, tipos associados, restrições
e contratos de método de contexto. Um registro de contexto simples não é um protocolo e
não pode ser o protocolo em uma declaração `implement`; inversamente, um protocolo de
restrição simples declarado sem `context` não pode ser solicitado em uma
cláusula `using [...]`. Métodos de protocolos de contexto também podem ser vinculados como valores
de método, além de serem chamados diretamente.

Um `mount` renomeado retém a identidade do protocolo selecionado. Chamadas por meio do seu
vínculo `using` verificam os tipos de argumento e resultado declarados, incluindo quaisquer
contextos adicionais exigidos pelo método. Importar um tipo não realiza
também o `mount` dos tipos ou contextos usados por seus campos; faça `mount` de cada nome que usar no
seu próprio código-fonte explicitamente.

## Meta-contextos — o espelho em tempo de compilação {#meta-contexts-the-compile-time-mirror}

O sistema de contextos estende-se à programação em tempo de compilação: funções
`meta fn` declaram suas capacidades com a **mesma sintaxe `using [...]`**
das funções de tempo de execução, mas os contextos são fornecidos pelo compilador
e executam em tempo de compilação com custo zero em tempo de execução.

```verum
// Contexto de tempo de execução — provedor explícito no local de chamada
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Meta-contexto — o provedor é o compilador, implícito
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Quatorze contextos específicos de meta acompanham a linguagem: `BuildAssets`,
`TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`,
`CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
`MetaBench`, `StageInfo`, `Hygiene`. Grupos compostos como
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` espelham o
padrão `using WebRequest = [...]` para contextos de tempo de execução. Consulte
**[stdlib → meta](/pt-br/docs/stdlib/meta)** para a superfície completa da API.

## Onde contextos são apagados {#where-contexts-are-erased}

Contextos fornecidos estaticamente (via `@injectable` com resolução
em tempo de compilação, ou `provide` em um grafo de chamadas monomórfico) são **totalmente
apagados** — o código gerado chama a função concreta diretamente.

Contextos fornecidos dinamicamente custam um carregamento de ponteiro do armazenamento
local da tarefa por acesso (~5–30 ns).

## O que os contextos *não* são: uma alternativa deliberada a efeitos algébricos {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

O sistema de contextos de Verum é **injeção de dependências baseada em capacidades**,
e não um sistema de efeitos algébricos. A distinção é uma escolha consciente
de projeto e vale ser destrinchada porque os dois mecanismos costumam ser
confundidos.

### A tradição dos sistemas de efeitos {#the-effect-system-tradition}

Em linguagens como **Koka**, **Effekt**, **Eff**, **Frank** e
**OCaml 5**, toda interação com o mundo externo (logging, E/S,
não determinismo, estado mutável, exceções) é modelada como uma *operação de
efeito* que um *handler* envolvente interpreta. Handlers podem
retomar a computação suspensa com um valor, abortá-la, executá-la muitas
vezes (dando suporte à busca não determinística) ou compor-se com outros
handlers para empilhar interpretações. Isso subsume injeção de dependências,
tratamento de exceções, corrotinas, geradores, estado transacional e
programação lógica em um único mecanismo elegante.

```koka
// Koka — Logger como um efeito algébrico
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // isso pode suspender!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // o handler escolhe o que fazer
  }
  greet("world")
}
```

### Por que Verum não faz isso {#why-verum-does-not-do-this}

Operações de efeito não são chamadas de função comuns. Uma operação pode
em princípio capturar sua própria continuação, de modo que cada local de chamada precisa ser
compilado como se uma troca de pilha pudesse acontecer. A transformação de passagem
de evidências de Koka, o estilo de passagem de capacidades de Effekt e o runtime baseado em fibras de OCaml 5
todos reduzem esse custo, mas o preço da maquinaria completa de efeitos
é pago mesmo por operações que nunca chegam a retomar.

A observação empírica que orientou o projeto de Verum: em código real,
**a esmagadora maioria das operações "com efeito" é simples
injeção de dependências.** "Me dê um `Logger`." "Me dê um `Database`."
"Me dê um `Clock`." Essas chamadas não querem capturar sua
continuação. Elas querem um despacho por vtable e uma maneira de serem simuladas (mocked) em
testes.

### O compromisso que Verum assume {#the-tradeoff-verum-makes}

O sistema de contextos de Verum atende a esse caso comum com um mecanismo que todo
programador de sistemas já entende:

| Dimensão              | Efeitos algébricos (Koka, Effekt, OCaml 5)    | Sistema de contextos de Verum (`using [...]`)      |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Poder**             | Handlers podem `resume`, `abort`, multi-shot  | Despacho virtual simples; sem retomada             |
| **Compilação**        | Passagem de evidências / CPS / troca de pilha de fibra | Despacho por vtable sobre armazenamento local da tarefa |
| **Custo por chamada** | Dezenas de nanossegundos mesmo para ops triviais | ~5–30 ns dinâmico, zero quando monomorfizado       |
| **Modelo de custo**   | Toda op com efeito pode suspender             | Custo de chamada de função, independente do nº de ops |
| **Testes**            | Troca o handler                               | Troca o provedor (`provide X = mock`)              |
| **Interação assíncrona** | Efeitos subsumem assincronia               | Assincronia ortogonal a contextos, compõem de forma limpa |
| **Modelo mental**     | Aprender álgebra de handlers / mônadas livres | "É DI com uma sintaxe em nível de linguagem"       |

Para os **5 % dos casos** em que a reinterpretação *é* o ponto —
busca não determinística, programação probabilística, parsers com
backtracking, busca de provas — Verum oferece metaprogramação, combinadores
de táticas e continuações explícitas (`async`/`await`,
geradores no estilo de corrotinas). Nenhum deles impõe um custo em tempo de execução a
cada função do programa.

### O que isso significa na prática {#what-this-means-in-practice}

- **Uma chamada `Logger.info` é um despacho por vtable**, não um ponto de suspensão.
- **Provedores de contexto compõem por escopo léxico**, não por handlers
  empilhados.
- **Adicionar um contexto à assinatura de uma função não muda sua
  ABI** além de adicionar um requisito de capacidade; o caminho de código
  gerado tem a mesma forma.
- **DI em tempo de compilação e em tempo de execução compartilham uma única superfície** — `using [...]`
  para ambos. Sistemas de efeitos não unificam meta em tempo de compilação com
  DI em tempo de execução dessa forma.

Se você vem de Koka ou OCaml 5, o ajuste mental é:
**os contextos de Verum fazem menos por projeto.** Você perde `resume`. Você ganha um
modelo de custo que permanece plano conforme seu programa cresce, a capacidade de entregar
uma pilha de contextos para um `spawn` e vê-lo simplesmente funcionar, e toda a
álgebra de injeção de dependências sem nenhuma da cerimônia de frameworks
que linguagens sem um mecanismo de DI em nível de linguagem precisam empilhar por
cima.

## Gramática {#grammar}

Da [referência da gramática](/pt-br/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Exemplo resolvido — conectando um serviço web {#worked-example-wiring-a-web-service}

Um ponto de entrada de nível superior típico empilha cada contexto uma única vez. Este é
um esboço estrutural, não um programa autônomo: `ConsoleLogger`,
`PrometheusMetrics`, `HttpServer`, `Request`/`Response` e
`ok_response` são fornecidos pela aplicação — `core` inclui `PgConfig`,
`PgAdapter`, `LogLevel` e `SystemClock` (via
`core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

A forma multi-`provide` recebe vínculos separados por vírgula e um
bloco OBRIGATÓRIO — os vínculos ficam em escopo apenas para o bloco e
nada mais. Um vínculo único pode usar `provide X = v;` para durar até
o fim do escopo envolvente, ou `provide X = v { ... }`.

A função `handle` declara cada capacidade de que precisa em sua
assinatura. Chamar uma operação de contexto ou uma função que exige contexto
sem declarar a capacidade exigida (ou fornecê-la via `provide`)
é recusado com `error<E613>: context 'Database' used but not declared in
function signature`.

A obrigação se propaga. Chamar `handle(req)` a partir de uma função que não
declara contextos é recusado:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Declarar um contexto *diferente* tampouco satisfaz a exigência — a
verificação compara nomes, não a presença de uma cláusula `using`. Assim, um
requisito não pode ser perdido envolvendo a chamada em uma função, que
é o que "sem estado oculto" precisa significar para ter algum valor.

Testes trocam por um mock:

```verum
@test
async fn test_handler() {
    // Vários contextos de uma vez: vínculos separados por vírgula, UM bloco.
    // `in` limita o escopo de um ÚNICO vínculo e não encadeia.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Quais desses quatro vêm na biblioteca padrão e quais você escreve"}
`core/` inclui os contextos padrão de tempo de execução — `Logger`, `Clock`,
`Database`, `Metrics` e cinco outros em `core/context/standard.vr`,
além de `Random` em `core/context/random.vr` (com mais 24 contextos de domínio e
meta distribuídos pelo restante de `core/`) — e um dos dublês de teste
acima: `NullLogger` (`core/base/log.vr`). Os outros três ficam a seu cargo
definir de acordo com o esquema da sua aplicação:

```verum
// Os três que o exemplo substitui são declarados pelo teste, e não por core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Nenhum framework de mocking. Nenhum contêiner de DI. Contextos são interfaces de
capacidade declaradas (não tipos de valor comuns); `provide` vincula uma
implementação concreta para um escopo léxico, e o compilador verifica o restante.

Construção completa no [tutorial de serviço HTTP](/pt-br/docs/tutorials/http-service).

## Veja também {#see-also}

- **[Stdlib → context](/pt-br/docs/stdlib/context)** — os tipos `Provider`, `Scope`
  e `ContextError`.
- **[Assincronia e concorrência](/pt-br/docs/language/async-concurrency)** —
  como contextos fluem entre tarefas.
- **[Arquitetura → ambiente de execução (θ+)](/pt-br/docs/architecture/execution-environment)**
  — como o contexto interage com memória / recuperação / concorrência.
- **[Arquitetura → níveis de execução](/pt-br/docs/architecture/runtime-tiers)**
  — como o runtime implementa armazenamento local à tarefa.
- **[Tutorial de serviço HTTP](/pt-br/docs/tutorials/http-service)** —
  injeção de contextos e testes com mocks de ponta a ponta em um serviço HTTP.
- **[Receitas → estado compartilhado](/pt-br/docs/cookbook/shared-state)** — quando
  um contexto envolvido em `Mutex` é a forma adequada.
