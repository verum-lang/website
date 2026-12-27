---
sidebar_position: 8
title: Tipos Lineares e Afins
description: "Recursos usados exatamente uma vez e no máximo uma vez no nível de tipos, impostos em tempo de compilação com custo zero em tempo de execução."
locale: "pt-br"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/pt-br/docs/language/linearity"
---

# Linearidade — tipos lineares e afins {#linearity-linear-and-affine-types}

> **Resumo.** Um valor *linear* deve ser consumido **exatamente uma vez**. Um
> valor *afim* pode ser consumido **no máximo uma vez**. Um valor comum
> é **irrestrito** (usado zero ou mais vezes). Linearidade é uma
> propriedade de tempo de compilação — ela desaparece em tempo de execução.

```verum
type affine FileHandle is { fd: Int };   // pode ser descartado, não pode ser duplicado
type linear Promise<T> is { pending: Shared<Cell<T>> }; // deve ser resolvido
type Point is { x: Int, y: Int };        // comum — duplicar/descartar livremente
```

:::caution{title="Limpeza de recursos"}
Modificadores de recurso restringem como um valor pode ser usado; eles não
estabelecem, por si sós, que seu destrutor seja executado corretamente em todo caminho
de execução. Tanto o interpretador quanto o AOT nativo oferecem suporte à desestruturação
de tuplas afins e lineares próprias (`let (key, value) = entry;`, incluindo parcial
`(key, _)`), e o interpretador oferece suporte a transferências de variáveis locais afins
resolvidas para registros e variantes. Chamadas genéricas, propriedade em pool e destruição
automática geral em programas nativos permanecem incompletos. Verifique o contrato de limpeza
da API afetada antes de depender da saída de escopo para fechar um manipulador ou
liberar um bloqueio. Consulte [estado de implementação](#implementation-status).
:::

## Início rápido {#quick-start}

Declare um recurso `affine` (descartado com segurança na saída do escopo) ao lado de um recurso
`linear` (`OneTimeTicket`) que deve ser consumido exatamente uma vez por `redeem`:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## Por que linearidade? {#why-linearity}

A maioria dos sistemas de tipos rastreia **o que** um valor é. A linearidade adiciona uma
pergunta ortogonal: **quantas vezes** você pode usá-lo. Essa é
exatamente a pergunta que você faz quando um valor representa um *recurso*:

| Recurso | Problema sem linearidade | Contrato de recurso pretendido |
|---|---|---|
| Manipulador de arquivo | Fechamento duplo / vazamento | O fechamento ocorre **exatamente** (linear) ou **no máximo** (afim) uma vez |
| Guarda de bloqueio | Desbloquear duas vezes / nunca | `MutexGuard` não pode escapar da região que adquiriu o bloqueio |
| Conexão de rede | Vazamento de sockets | Toda `Connection` termina em `.close()` — estaticamente |
| Transação de banco | Commit duplo acidental | `Tx` consumido por `commit()` ou `rollback()`, nunca ambos |
| Nonce criptográfico | Reuso de nonce | `Nonce` é linear — reuso é um erro de tipo |
| Capacidade física | Duplicação acidental | `AdminToken` usado uma vez por operação |
| Buffer de GPU | Liberação após desmapeamento | O mapeamento consome o buffer; o desmapeamento o restaura |
| Transmissor one-shot | Envio duplo | `oneshot.Sender<T>` move-se para `.send(v)` e se encerra |

A resposta de Verum — inspirada na **teoria de tipos subestrutural** (Girard,
Wadler) e no **Linear Haskell** — é um atributo de primeira classe na
definição do tipo. O compilador então se recusa a deixar você duplicar ou
descartar valores que não devem ser duplicados ou descartados.

### Comparação com alternativas {#compared-with-alternatives}

| Abordagem | Limites | Verum |
|---|---|---|
| Move/borrow em Rust | A linearidade é implícita — todo tipo não-`Copy` é afim, sem meio de proibir descartes. O trait `Drop` executa na saída do escopo. | `linear` explícito força o consumo; `affine` corresponde ao padrão do Rust. |
| `unique_ptr` em C++ | Sem duplicação, mas destrutores inseridos pelo compilador significam que você **sempre** descarta — sem verificação de "deve ser consumido". | `linear` prova estaticamente o consumo. |
| `LinearTypes` em Haskell | A linearidade fica na seta (`a %1 -> b`), não no tipo. Verboso para propagar. | Linearidade no **tipo** — propaga-se automaticamente por registros/variantes. |
| Tipos de sessão (ex. `session-haskell`) | DSL separada, difícil de misturar com código normal. | Tipos de sessão tornam-se valores lineares comuns — um único modelo. |
| Gerenciadores de recursos em tempo de execução | Fechamento duplo capturado em tempo de execução, quando muito. | Capturado pelo verificador de tipos antes de o programa rodar. |

## As três espécies de recursos {#the-three-resource-kinds}

Todo tipo em Verum possui uma **espécie de recurso** (*resource kind*) — uma classificação que o
compilador deriva da definição do tipo.

```
ResourceKind = Copy      // uso irrestrito
             | Affine    // no máximo uma vez
             | Linear    // exatamente uma vez
```

Regras:

- Um valor comum tem uso **irrestrito**. Para uma restrição `T: Copy`,
  o verificador confere a implementação canônica de `Copy` em relação aos
  campos armazenados e payloads de variantes. Uma referência imutável pode ser
  duplicada. Referências exclusivas e payloads afins ou lineares são
  rejeitados. Um campo genérico do tipo `T` exige evidência de que `T: Copy`.
  Uma especialização de `Drop` pode coexistir quando seus argumentos de tipo excluem
  todo caso coberto por `Copy`.
- Um tipo é **Affine** se for declarado `affine` **ou** se qualquer campo
  for Affine.
- Um tipo é **Linear** se for declarado `linear` **ou** se qualquer campo
  for Linear.

Essa é a *regra de contágio*: contêineres estruturais **herdam** a
disciplina de recurso mais forte de qualquer payload. É o que torna a
linearidade componível sem anotações.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile é automaticamente Affine — o payload de Some é Affine
```

## Sintaxe {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Embora Verum designe apenas `let`, `fn` e `is` como suas palavras-chave de
vocabulário central, tanto `linear` quanto `affine` são tokens reservados no
lexer e são rejeitados na posição de vinculação de variável (`E071`).

### Sintaxe aplicada {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// genérico com conteúdo sensível à linearidade
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> é automaticamente Linear por contágio.
```

## Um primeiro exemplo — arquivos que não ficam sem fechar {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f foi movido para esta chamada; ele foi consumido.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Usando-o:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // empréstimo, não consome
    close(f);                    // consome exatamente aqui
    // close(f); // ERRO: f já foi consumido
}
```

Se você esquecer `close(f)`, `f` é meramente *descartado* — o que `affine`
permite. Se quiser tornar o fechamento **obrigatório**, declare-o
linear:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // ERRO ao fim do escopo: f é um valor linear e não foi consumido
}
```

O mesmo programa agora se recusa a compilar até que você chame `close(f)`
em todo caminho de fluxo de controle.

## Movendo, emprestando, consumindo {#moving-borrowing-consuming}

Existem três operações sobre qualquer valor; a linearidade altera quais delas são
permitidas.

| Operação | Copy | Affine | Linear |
|---|---|---|---|
| Cópia implícita `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Movimentação (*move*) `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Descarte (*drop*, fim do escopo, sem consumidor) | ✓ | ✓ | ✗ |
| Empréstimo `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Correspondência de padrão sem vinculação | ✓ | ✓ | ✗ |

O empréstimo é **sempre** permitido independentemente da linearidade. Uma
referência nunca consome seu alvo:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` recebe uma referência compartilhada; o chamador ainda possui a conexão
linear após o retorno da chamada.

## Consumindo por correspondência de padrões {#consuming-by-pattern-matching}

Desestruturar um registro linear o consome e produz os campos
individualmente, cada um com sua própria espécie de recurso:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o é consumido; slot é Linear
    slot.take().unwrap()         // slot é consumido aqui
}
```

Para um tipo *variante* linear, cada braço do `match` deve consumir o
payload:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // consome sock
    Live(conn)      => conn.shutdown(),  // consome conn
    Closed          => {},                // nada para consumir
}
```

O compilador verifica que **todo** braço dá conta do payload.
Passar adiante sem consumir o payload é um erro de tipo
(linear) ou aviso (afim + `@must_use`).

## Dividindo um valor linear {#splitting-a-linear-value}

Às vezes um único valor linear precisa se tornar dois, por exemplo a divisão
de uma conexão full-duplex em um leitor e um escritor:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Ambas as metades retornadas herdam a linearidade, portanto o chamador ainda deve
consumir cada uma.

Desestruturar uma tupla afim ou linear própria nomeada (`let (key, value) = entry;`,
incluindo padrões parciais como `let (key, _) = entry;` e apelidos de tipo
transparentes) transfere a propriedade de cada constituinte vinculado diretamente sem clonar
e retira os constituintes ignorados na saída do escopo tanto no Nível 0 quanto no AOT de Nível 1.
Mover um constituinte afim ou linear para fora de um empréstimo desreferenciado ou
por meio de uma movimentação de campo não autorizada continua sendo rejeitado.

## Emprestando um valor linear {#borrowing-a-linear-value}

A linearidade **não** quebra referências. Um `&T` ou `&mut T` para um
`T` linear continua sendo um empréstimo livremente copiável durante seu tempo de vida:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db ainda está vivo e é linear; deve ser consumido abaixo
    db.close();
}
```

Regra prática: **a linearidade governa a propriedade, as referências governam
o tempo de vida.** Elas se compõem ortogonalmente, e o CBGR (o sistema de
referências geracionais baseadas em capacidades) torna o lado do tempo de vida seguro
sem GC.

## Setas de função lineares {#linear-function-arrows}

Verum usa linearidade em nível de tipo, não em nível de seta. Mas há um
caso em que uma seta importa: **consumidores de ordem superior**. Uma closure
que consome um argumento linear não pode ser ela própria duplicada, ou seu
único argumento seria consumido duas vezes. O compilador infere isso
automaticamente:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// A closure passada é tratada como capturando linearidade se mover
// um valor linear para dentro de seu ambiente.
```

Raramente você precisa pensar nisso explicitamente; as regras de captura de closure
fazem com que a espécie correta decorra naturalmente.

## Linearidade e `async` {#linearity-and-async}

Uma `async fn` que recebe um parâmetro linear o consome uma vez quando
chamada. Disparar uma tarefa que captura dados lineares produz um manipulador
de tarefa que não pode ser aguardado ou duplicado mais de uma vez:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // ERRO: task captura dados lineares e já foi aguardada
}
```

Uma tarefa ou `Future<T>` que captura dados lineares herda a linearidade e
deve ser consumida uma vez.

## Padrões: APIs lineares canônicas {#patterns-canonical-linear-apis}

### Typestate via parâmetros `self` lineares {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Cada transição **consome** o estado antigo e **produz** o
novo. O compilador prova que você nunca pode enviar em uma conexão fechada
nem fechar duas vezes.

### Builder com completude em tempo de compilação {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` só pode ser chamado após `.host(..)` e `.auth(..)`.
Os builders intermediários são lineares, então você não pode descartá-los
no meio do caminho.

### Canais one-shot {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // consome Sender, não pode enviar duas vezes
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Tokens de capacidade {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n consumido; impossível reutilizar
    ...
}
```

Reuso de nonce — a clássica armadilha criptográfica — torna-se um *erro de
tipo*. Nenhuma verificação em tempo de execução, nenhuma disciplina de revisão de código.

## Interação com outros recursos {#interaction-with-other-features}

### Com tipos de refinamento {#with-refinement-types}

Linearidade e refinamentos são ortogonais. Você pode ter um tipo linear
refinado:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

O refinamento é verificado por SMT; a linearidade é verificada pelo
rastreador de recursos. Nenhum dos dois subsume o outro.

### Com sistema de contextos {#with-context-system}

Um valor linear que flui através de uma fronteira de contexto continua linear:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx consumido por action, ou action retorna erro
}
```

### Com CBGR (referências em três níveis) {#with-cbgr-three-tier-references}

Referências não consomem, independentemente do nível:

| Referência | Interação com `T` linear |
|---|---|
| `&T` | Empresta um `T` linear sem consumir. Tempo de vida gerenciado pelo CBGR. |
| `&mut T` | Empresta exclusivamente; o chamador recupera a propriedade após o término do empréstimo. |
| `&checked T` | Mesma semântica; prova de tempo de vida em tempo de compilação. |
| `&unsafe T` | O chamador deve documentar manualmente por que o empréstimo não viola a linearidade. |

### Com copadrões {#with-copatterns}

Um fluxo `cofix` pode produzir valores lineares se o consumidor o
conduzir linearmente. É assim que geradores `async` preservam a semântica
de uso único (*one-shot*).

## Armadilhas comuns {#common-pitfalls}

### "Não consigo usar `match` porque todo braço move o valor" {#i-can-t-use-match-because-every-arm-moves-the-value}

Esse é exatamente o objetivo. Se todo braço mover o valor linear para fora, o
compilador fica satisfeito. Se alguns braços não consumirem, você recebe um
erro — e isso é um bug real: um vazamento de recurso naquele caminho.

### "Preciso compartilhar um valor linear entre tarefas" {#i-need-to-share-a-linear-value-between-tasks}

Você não pode — isso violaria o consumo único. Envolva-o em
`Shared<Cell<T>>` ou passe-o por meio de um canal para a tarefa consumidora.
"Propriedade compartilhada" e "linearidade" são contraditórias; valores lineares
pertencem a exatamente um consumidor.

### "Quero linear, mas meu campo é `Int`, que é Copy" {#i-want-linear-but-my-field-is-int-which-is-copy}

A linearidade propaga-se **para cima**, não **para baixo**. Um registro linear pode
conter campos Copy; ler esses campos por correspondência de padrão consome
o registro e libera os primitivos. Os primitivos passam então a ser
livremente utilizáveis.

### "`Drop` executa destrutores para mim em Rust; por que Verum é diferente?" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

O `linear` de Verum proíbe especificamente essa conveniência porque
**descartes silenciosos escondem bugs**. Se quiser limpeza automática na saída do
escopo, use `affine` junto com um atributo `@must_use` — o compilador
emitirá um aviso, mas não impedirá você.

### "Esqueci de consumir em um ramo de um `if`" {#i-forgot-to-consume-in-one-branch-of-an-if}

O verificador de recursos exige que um valor linear seja consumido ao longo de **todo**
caminho alcançável de fluxo de controle. Se um ramo consome `tx` (por exemplo,
`tx.commit()`) e outro prossegue sem consumi-lo, o compilador
rejeita a função. Consuma `tx` em todo ramo (`tx.commit()` ou
`tx.rollback()`), ou mova a chamada consumidora para depois da expressão `if`.

## Linearidade e genéricos {#linearity-and-generics}

Um genérico sobre `T: Any` é permitido independentemente da espécie de recurso
de `T`, mas o compilador propaga restrições de espécie:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Se chamado com `T` linear, o argumento `v` deve fluir para exatamente
um uso — neste caso, para dentro de `Some(v)`, que é um uso. O
código genérico não se importa; a instanciação se importa.

Para exigir explicitamente uma espécie, use uma **restrição de linearidade**:

```verum
fn drop_silently<T: Affine>(_: T) {}
// chamável somente quando T for Copy ou Affine, nunca Linear
```

Uma função que precisa de duplicação implícita de um parâmetro desconhecido pode
exigir `T: Copy`. O chamador deve fornecer a declaração correspondente.

Interfaces de declaração compiladas retêm tipos de parâmetro e de resultado de origem
separadamente das convenções de chamada apagadas. Resultados de construtores e restrições
de chamáveis podem, portanto, fornecer testemunhas genéricas de propriedade após serialização,
ligação e especialização. Evidências de declaração ausentes permanecem desconhecidas; um
tipo de retorno apagado ou uma dica textual de tipo não pode autorizar a transferência de propriedade.
Essa preservação de metadados não estabelece limpeza genérica completa nem
cobertura nativa de destrutores.

## Linearidade e protocolos {#linearity-and-protocols}

Métodos de protocolo podem receber `self`, `&self` ou `&mut self`. Em um
tipo linear, `fn(self)` **consome** o receptor:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // consome
    fn size(&self) -> Int { fs_size(self.fd) } // empresta
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Protocolos que desejam ser implementáveis por tipos lineares devem
declarar o receptor com cuidado — caso contrário os implementadores não conseguem
fornecer o método.

## Estado de implementação {#implementation-status}

| Recurso | Estado | Notas |
|---|---|---|
| `type_def` `linear` / `affine` | **Estável** | declarado no nível de tipo |
| Rastreamento de espécie de recurso | **Estável** | três espécies: Copy / Affine / Linear |
| Regra de contágio (espécie guiada por campos) | **Estável** | um registro herda a espécie do campo mais estrito |
| Consumo único em `self` linear | **Estável** | imposto na inferência |
| Verificação de descarte entre braços de `if`/`match` | **Em amadurecimento** | todo braço deve consumir / mover de forma equivalente |
| Verificação de descarte entre laços | **Experimental** | coberto pela suíte de testes de linearidade |
| Restrições de espécie `Linear` / `Affine` em genéricos | **Experimental** | parser as entende, inferência parcial |
| Desestruturação de tuplas afins e lineares | **Suportado** | variáveis locais próprias nomeadas, parâmetros, parcial `(k, _)` e apelidos transparentes em Nível 0 e AOT de Nível 1 |
| Transferência afim para registros e variantes | Parcial | declarações locais resolvidas no interpretador; propriedade genérica permanece incompleta |
| Destruição nativa automática | Incompleto | um modificador de recurso não é garantia de execução de destrutor nativo |
| Setas polimórficas em linearidade | Sem suporte | — |

As fixtures de conformidade ficam em `vcs/specs/L0-critical/memory-safety/`
(incluindo `cbgr-analysis/linear_types.vr` e
`linear_unconsumed_on_one_branch.vr`). Verificações de uso em tempo de
compilação e limpeza em tempo de execução são requisitos separados; passar em um
não estabelece o outro.

## Perguntas frequentes {#faq}

**A linearidade é herdada por `&T`?** Não. Referências são sempre
irrestritas; apenas o proprietário subjacente é rastreado.

**Posso implementar `Clone` para um tipo linear?** Sim. Um `clone` explícito
pode construir um novo recurso que carrega sua própria obrigação de consumo.
Declarar o marcador canônico `Copy` no mesmo armazenamento linear produz E405.

**A linearidade impacta o desempenho em tempo de execução?** Não. Ela é uma
disciplina em tempo de compilação. O código gerado é idêntico ao que um
programador Rust escreveria manualmente.

**E quanto a `Shared<T>` e `Heap<T>`?** `Shared<T>` possui contagem de
referências e, portanto, é duplicável, logo não pode envolver um payload linear
diretamente. `Heap<T>` é uma caixa proprietária única e carrega
payloads lineares livremente.

**Qual é a diferença em relação à propriedade do Rust?** Os tipos
não-`Copy` do Rust já são afins — apenas movimentáveis e descartáveis. Verum
adiciona o nível **linear** para tipos que devem ser consumidos, e torna
ambos os níveis declarações de primeira classe no tipo.

**Posso misturar campos lineares e não lineares?** Sim. A espécie do registro
é a mais forte de seus campos. Ler um campo não linear por
correspondência de padrão consome o registro.

## Veja também {#see-also}

- [Referências e CBGR](./references.md) — como empréstimos interagem com a linearidade.
- [Modelo de memória](./memory-model.md) — semântica de move/copy/drop em Verum.
- [Receita de typestate no cookbook](../cookbook/shape-safe.md) — um exemplo completo de typestate.
- [Sistema de contextos](./context-system.md) — injeção de dependência amigável à linearidade.
