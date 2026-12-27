---
sidebar_position: 11
title: Referências
description: "Documentação do Verum: Referências."
locale: "pt-br"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/pt-br/docs/language/references"
---

# Referências {#references}

O Verum possui três níveis de referência além de ponteiros brutos. A sintaxe de referência
seleciona uma obrigação de segurança; ela não seleciona o backend de execução
nem transfere a posse do valor referenciado.

| Forma | Quem estabelece a validade? |
|---|---|
| `&T` / `&mut T` | Referências gerenciadas usam validação CBGR em tempo de execução quando necessário. |
| `&checked T` / `&checked mut T` | O compilador deve estabelecer a prova exigida. |
| `&unsafe T` / `&unsafe mut T` | O programador é responsável pela validade. |

Estes são independentes dos [modos de execução](/pt-br/docs/architecture/runtime-tiers) interpretador/nativo.
Os layouts abaixo descrevem as estruturas de tempo de execução do CBGR, não uma
ABI estável de função estrangeira para toda referência rebaixada.

## Posse e empréstimo em resumo {#ownership-and-borrowing-at-a-glance}

| Forma | Posse | Verificação de segurança | Uso típico |
|---|---|---|---|
| `T` | Valor possuído (cópia por valor / movimentação para `affine`) | Tempo de compilação | Passagem padrão de dados e valores locais |
| `&T` / `&mut T` | Referência gerenciada emprestada | Verificação de cabeçalho CBGR (~1,2–1,7 ns; orçamento `< 15 ns`) | Empréstimo padrão em qualquer lugar |
| `&checked T` / `&checked mut T` | Referência estática emprestada | Prova de escape do compilador (0 ns) | Laços críticos comprovadamente locais |
| `&unsafe T` / `&unsafe mut T` | Referência não verificada emprestada | Prova de segurança do programador (0 ns) | Partes internas `unsafe` auditadas e kernels |
| `Heap<T>` | Alocação única no heap | Cabeçalho CBGR + descarte determinístico | Tipos recursivos, endereços fixos estáveis |
| `Shared<T>` | Proprietário no heap com contagem de referências atômica | Contagem de referências atômica + CBGR | Estado compartilhado imutável / com mutabilidade interior entre tarefas |
| `*const T` / `*mut T` | Ponteiro bruto da ABI C | `unsafe` obrigatório para desreferenciar | Fronteiras FFI (`extern "C"`) e MMIO |

## Nível 0 — `&T` (gerenciada) {#tier-0-t-managed}

O padrão. Uma referência de 16 bytes (`ThinRef<T>`) composta por:

- um ponteiro de 8 bytes para o objeto;
- uma tag de geração de 4 bytes;
- 4 bytes de metadados de época/capacidade.

Para tipos sem tamanho fixo (fatias, `dyn Protocol`), a referência é um `FatRef<T>`
de 32 bytes que carrega um comprimento adicional ou ponteiro de vtable.

**Cada desreferência** realiza uma verificação CBGR (referências geracionais baseadas em capacidades) contra o cabeçalho
do objeto, com um orçamento-alvo de projeto `< 15 ns` (eliminado para `0 ns`
quando a análise de escape promove a referência para `&checked T`). Se
a geração tiver avançado, a verificação aborta com um
`UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Quando o compilador consegue provar que a referência não pode ficar pendente**, a análise
de escape pode selecionar o nível verificado para seus usos e eliminar a validação
em tempo de execução. A promoção é uma decisão em tempo de compilação baseada no fluxo
real da referência; um exemplo curto por si só não é prova de promoção.

Um registro por valor pode armazenar uma referência mutável. Por exemplo, se o
campo de registro `entry.current` tem tipo `&mut Cell`, um método que recebe
`self` pode atribuir a `self.current.value`. Substituir a referência em
`self.current` exige acesso mutável ao registro. Tomar emprestado o
registro através de `&Entry` concede acesso de leitura ao longo desse caminho.

## Nível 1 — `&checked T` (custo zero) {#tier-1-checked-t-zero-cost}

Um ponteiro bruto de 8 bytes com uma **prova em tempo de compilação** de que o ponteiro está
vivo durante o tempo em que é usado.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` expressa um requisito para uma referência provada pelo compilador.
É útil em fronteiras onde os fatos de tempo de vida e aliasing estão
disponíveis para análise. Não é uma conversão que torna memória arbitrária
segura, e não remove as obrigações do chamador quando o ponteiro
se originou em código inseguro.

`&checked T` é tipicamente usado:
- em caminhos críticos onde mesmo uma verificação CBGR por desreferência se acumula em
  sobrecarga mensurável (bilhões de iterações por quadro);
- em fronteiras de função onde o chamador naturalmente fornece uma referência de curta duração;
- em código genérico numérico / de iteradores onde a análise de escape do
  compilador é robusta.

## Nível 2 — `&unsafe T` (você prova) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` tem o mesmo layout de 8 bytes que `&checked T`, mas não exige
prova do compilador. Criar uma, passá-la e armazená-la é seguro;
**desreferenciá-la** exige um bloco `unsafe { ... }`.

Você usa `&unsafe T` quando:
- faz interface com código C;
- o compilador genuinamente não consegue verificar uma propriedade que você sabe que vale
  (por exemplo, um ponteiro oriundo de uma região mapeada em memória);
- escreve primitivas dentro de `core.mem`.

Em código de aplicação, `&unsafe T` deve ser raro — tipicamente confinado
a uma única função com um comentário explicando a obrigação.

## Níveis como receptores de método {#tiers-as-method-receivers}

O receptor de um método recebe um nível da mesma maneira que qualquer outra referência:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Nível 0
    fn read_fast(&checked self) -> Int { self.value } // Nível 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Nível 2
}
```

Todos os três são métodos, chamados da mesma forma — `c.read_fast()`. O nível
muda a obrigação de segurança da referência. A busca de método ainda usa o
tipo declarado do receptor.
Um receptor por posse (`%self`) e um receptor por valor (`self`) também são
métodos; apenas uma função sem receptor algum é uma função associada,
chamada como `Counter.new()`.

## Regras de coerção {#coercion-rules}

```
&checked T   ≤   &T             (alargamento automático)
&unsafe T    ≤   &checked T     (exige `unsafe`)
&T           ↛   &checked T     (exige prova)
&T           ↛   &unsafe T      (exige `unsafe`)
```

## Alcançando através de um invólucro — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` associa um invólucro a um `Target` e fornece uma referência para
esse alvo. Acesso a campos, indexação e busca de métodos podem seguir essa
relação. A grafia explícita `(*wrapper).method()` torna a
desreferência intermediária visível no código-fonte.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

Nesta declaração, `Boxy<Item>` tem `Target = Item`. Ele não se torna
`Item`: o invólucro mantém seu próprio tipo e quaisquer métodos declarados sobre
ele. Métodos pertencentes ao receptor têm precedência sobre a busca através de uma
cadeia `Deref`. Uma operação mutável também precisa da referência mutável apropriada
e do contrato `DerefMut`; `Deref` por si só não concede mutação.

Use `&*guard` para tomar emprestado o alvo de uma implementação de `Deref`. Se a
vinculação for mutável e seu tipo implementar `DerefMut`, `&mut *guard`
toma emprestado o mesmo alvo exclusivamente. Escritas através dessa referência permanecem
visíveis através do guarda depois que o empréstimo termina.

As restrições genéricas do chamador determinam se uma implementação condicional está disponível no invólucro. Para `value: &Maybe<T>` em uma função com `T: Clone`, `value.clone()` retorna `Maybe<T>`. Um valor presente clona sua carga útil uma vez. Um valor vazio retorna `None`.

Um alvo de `Deref` é tomado emprestado mesmo quando o próprio invólucro é possuído.
Chamar um método que recebe um alvo afim ou linear por valor, portanto,
exige uma posse que `Deref` não fornece. Métodos que recebem `&self`
podem inspecionar o alvo repetidamente. Essa distinção também se aplica através de
aliases de referência e desreferências aninhadas.

`Heap<T>` e `Shared<T>` declaram essa relação na biblioteca
padrão. Quando um guarda afim implementa `Drop`, uma referência obtida
através de sua implementação de `Deref` ou `DerefMut` só pode ser usada enquanto
o guarda estiver vivo. Isso também se aplica quando o guarda armazena uma referência
a dados que vivem mais do que ele. Leia ou atualize o valor protegido antes de o
guarda sair de escopo.

**Limitação conhecida:** receptores de invólucro qualificados,
resultados de métodos encadeados e campos aninhados através de `Deref` ainda possuem
lacunas no compilador em algumas compilações. Em particular, um acesso direto funcionando
no interpretador não prova que uma cadeia genérica importada
preserva seu tipo durante a compilação nativa. Correções sob
validação não são uma garantia geral de compatibilidade.

## Identidade de tipo qualificada {#qualified-type-identity}

Um nome qualificado identifica o módulo declarante bem como o tipo.
Montar (`mount`) o tipo introduz uma grafia local para essa identidade:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Aqui `Shared<AtomicBool>` refere-se ao mesmo argumento de tipo que a
grafia qualificada, porque o `mount` explícito resolve `AtomicBool`
para essa declaração. `Shared<Int>` é uma instanciação diferente.
Dois módulos não relacionados que declaram um tipo com o mesmo nome curto não
tornam esses tipos intercambiáveis.

A mesma regra de identidade se aplica dentro de referências e argumentos genéricos
aninhados. Use `mount` explícitos ou nomes qualificados em fronteiras de módulo
para deixar clara a declaração pretendida; a qualificação não realiza
uma conversão. Veja [módulos](/pt-br/docs/language/modules).

**Limitação conhecida:** assinaturas importadas e
parâmetros de referência qualificados na origem ainda possuem propagação incompleta de
identidade de tipo em alguns caminhos do compilador. Não encurte um nome de tipo
para tornar um tipo não relacionado aceitável, nem trate um diagnóstico de palpite de campo
como evidência de que o compilador selecionou o layout de registro correto.

## Tempo de vida de recursos {#resource-lifetime}

Quando um parâmetro ou resultado de função exige um `Int`, ele pode receber um
inteiro emprestado. Por exemplo, uma função declarada como `fn slot(n: &Int) -> Int`
pode retornar `n`, e o chamador pode usar seu resultado como índice de vetor. Um
registro sem restrições passado dessa forma fornece uma cópia independente. Um parâmetro
cujo tipo selecionado é `&T` mantém a referência e suas permissões de acesso.

Um registro pode armazenar uma fatia para um armazenamento pertencente ao seu chamador. Para um campo
`data: &[Int]`, `&cursor.data[i]` toma emprestado um elemento desse armazenamento.
`&cursor.data[start..end]` toma emprestado um intervalo com o mesmo limite de tempo de vida.
Um cursor local pode retornar qualquer um dos valores enquanto o armazenamento subjacente permanecer
vivo. Tomar `&cursor.data` toma emprestado o campo descritor no próprio
cursor. Um método com vários retornos deve satisfazer o limite de tempo de vida em
cada ramo de retorno.

Um método pode tomar emprestado um campo de um elemento armazenado em uma lista. Por exemplo, quando `row = &rows[i]`, o método `clone` em `row.0` pode retornar um valor que mantém uma referência ao seu próprio campo. A lista de origem deve permanecer viva enquanto a cópia mantiver essa referência.

Um método que recebe `@noescape &mut self` e `@noescape other: &Holder<T>`
pode retornar uma referência já armazenada em qualquer um dos portadores. Ambos os empréstimos terminam
quando a chamada retorna. O chamador pode tomar emprestado o receptor novamente enquanto usa
o resultado, desde que o valor referenciado permaneça vivo.

Um quadro de sondagem (`polling frame`) pode manter um trabalhador por referência exclusiva e passar um campo
temporário separado para o método do trabalhador. Se o trabalhador retornar um `&Int` que ele
já mantém, o chamador pode manter essa referência após o quadro ser consumido.
O inteiro original deve permanecer vivo. Um trabalhador que armazena uma referência ao
campo temporário em seu próprio estado sobreviveria ao quadro que possui o campo temporário. O
compilador rejeita essa chamada mesmo quando o método retorna um inteiro possuído.
Um chamador genérico verifica a implementação selecionada do trabalhador, inclusive quando
importa o protocolo e o quadro de um arquivo compilado.

Uma closure retornada dentro de uma variante retém cada valor capturado. Um método concreto de
protocolo declarado como `fn command(&self) -> Job` pode copiar um campo `Int`
com `let n = self.n` e retornar `Job.Run(move || n)`. O comando
pode executar depois que o modelo sair de escopo. Se `n` for um campo do tipo
`&Int`, copiar o campo mantém a referência original. Seu referente deve
permanecer vivo até o último uso do comando. Tomar `&self.n` para um
campo `Int` toma emprestado o próprio modelo e impede a mutação desse campo
enquanto o comando mantiver o empréstimo. Essas verificações de tempo de vida também se aplicam quando
o chamador importa a implementação de um arquivo compilado.

Uma referência toma emprestado o acesso a um valor; o proprietário do recurso decide como
esse valor é destruído. Passar `&T`, desreferenciar um invólucro ou
converter um endereço não estabelece um novo proprietário. Verificações de validade de referência,
portanto, não podem substituir o comportamento correto de `Drop`.

A disciplina de recursos pertence ao valor, não a uma referência que aponta
para ele. Fazer correspondência (`match`) ou reemprestar uma referência a um valor afim ou linear
não consome o proprietário. Ler um recurso por valor a partir de armazenamento
emprestado é rejeitado, inclusive através de campos, elementos de tupla, indexação
e conversão implícita de argumento. Níveis de referência não removem esse
requisito de posse.

**Limitação conhecida:** a destruição geral de objetos possuídos nativos
e a liberação de guardas de bloqueio estão incompletas. Verificações de mutex do interpretador
também podem relatar um bloqueio liberado enquanto seu guarda ainda está em
escopo. O acesso emprestado pode funcionar enquanto o tempo de vida do proprietário está incorreto;
valide a posse ao longo do uso e da limpeza do guarda em cada backend.

Usar um resultado emprestado nativo através de acessadores de inicialização preguiçosa
também pode falhar após inicialização bem-sucedida. A cadeia de acessadores
`root_supervisor()` é um caso afetado. Verificar apenas o valor armazenado
não valida uma referência retornada através de toda a cadeia de chamadas. Veja
[cobertura de tempo de execução](/pt-br/docs/stdlib/runtime#submodule-status-overview).

## Copiando valores possuídos {#copying-owned-values}

Um `.clone()` explícito usa o método selecionado e seu contrato declarado. Um par `(A, B)` implementa o protocolo `Clone` quando ambos os componentes o implementam. Clonar um par chama a implementação de cada componente e preserva sua posição. Código genérico que exige `T: Clone` verifica ambas as testemunhas.

Um vetor de tamanho fixo `[T; N]` implementa `Clone` quando `T` o implementa. Clonar o vetor chama o método do elemento uma vez por índice em ordem crescente e coloca cada resultado em um novo vetor do mesmo comprimento. Um vetor vazio não chama nenhum método de elemento e ainda exige `T: Clone`.

Quando nenhum método declarado se aplica, o compilador pode admitir uma cópia estrutural de
um valor irrestrito cujo layout completo é conhecido. Registros aninhados, tuplas,
cargas úteis de tipos soma e vetores fixos copiam seus componentes possuídos independentemente:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

O resultado é `73`: alterar `copied.item` deixa `original.item` inalterado.
Um campo de referência retém sua referência e tempo de vida; copiar o
registro envolvente não copia seu referente nem permite que um empréstimo local escape.

Um getter pode retornar um registro contendo uma cópia retida de um manipulador compartilhado.
Por exemplo, consumir o token retornado por `CancellationTokenSource.token()`
deixa a fonte disponível para `cancel()`. Referências armazenadas no manipulador
mantêm seus tempos de vida originais. Um manipulador que carrega uma referência a um valor
local deve permanecer dentro do tempo de vida desse valor.

A cópia estrutural exige permissão para cada componente possuído. Recursos afins e
lineares, referências mutáveis, capturas de chamáveis desconhecidas e armazenamento
opaco são recusados. Uma função genérica, portanto, não pode assumir que todo
`T` possível suporte essa operação. Métodos de coleções e manipuladores compartilhados
mantêm seus próprios contratos de posse declarados; a regra estrutural não é um
instantâneo universal de um grafo de objetos arbitrário.

Uma verificação de posse com falha identifica a evidência necessária para copiar um valor ou
compartilhar uma captura de closure. Uma declaração VBC ausente nomeia o tipo cujo
descritor o bytecode precisa. Um tipo de campo ausente aponta para o registro
declarante e o campo, mesmo quando o valor externo contém vários registros.
Um diagnóstico de posse afim ou linear nomeia o componente que impõe
essa restrição. Tome emprestado esse componente ou transfira seu proprietário quando a duplicação
violar a restrição.

## Referências mutáveis {#mutable-references}

Cada nível tem uma variante mutável.

```verum
&mut T            // exclusiva, verificada por CBGR
&checked mut T    // exclusiva, custo zero
&unsafe mut T     // exclusiva, você prova
```

As regras padrão de aliasing aplicam-se em cada nível: enquanto uma referência
mutável existir, nenhuma outra referência para o mesmo valor (de qualquer nível)
pode coexistir.

Uma referência exclusiva pode viajar dentro de um resultado. A referência extraída mantém seu proprietário original emprestado.
Aqui o bloco interno libera o primeiro empréstimo antes que o código tome emprestada
a mesma alocação no heap novamente. Manter ambas as referências vivas causa um
erro de empréstimo na segunda chamada.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Um registro pode possuir uma lista de alocações no heap. Se seu campo for `children: List<Heap<Node<T>>>`, uma chamada para `bucket.children[0].as_mut()` toma emprestado o nó armazenado. O filho selecionado permanece emprestado enquanto o manipulador estiver vivo. Depois que o manipulador sai de escopo, o chamador pode atualizar um campo irmão como `bucket.keys`. Uma referência anexada ao nó através do manipulador deve viver tempo suficiente para que o nó a mantenha.

O AOT nativo de Nível 1 preserva o armazenamento de elemento de tupla emprestado entre chamadas de método e função tanto mutáveis quanto compartilhadas. Tomar emprestado um elemento de uma tupla armazenada em lista (`&mut rows[i].1` ou `&rows[i].1`), tomar emprestado uma tupla direta na pilha, retornar uma referência de elemento mutável dentro de uma variante como `Maybe<&mut T>` e passar um empréstimo mutável através de um método somente leitura `&self` preservam todos a identidade do slot para atualizações de campo, substituição de valor inteiro e leituras compartilhadas atenuadas.

## Mutabilidade interior {#interior-mutability}

Às vezes você precisa de mutação através de uma referência imutável (cache,
inicialização preguiçosa). A biblioteca padrão expõe isso via:

- `Cell<T>` — mutabilidade interior baseada em cópia, `!Sync`.
- `RefCell<T>` — verificada quanto a empréstimo em tempo de execução, `!Sync`.
- `OnceCell<T>` — escrita única, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — atômicos sem bloqueio (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — com bloqueio, `Sync`.

Esses tipos carregam a API de mutação; sua referência ainda é `&T` por
fora.

## Referências em estruturas de dados {#references-in-data-structures}

Armazenar uma referência em um registro não estende o tempo de vida do referente.
O compilador rejeita escapes conhecidos de armazenamento local, incluindo referências
selecionadas por `match` e referências transportadas em dados retornados. Referências
gerenciadas também recebem verificações CBGR quando desreferenciadas. Use um campo proprietário
quando a estrutura de dados precisar manter seu conteúdo vivo:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Um registro pode tomar emprestado outro registro que já mantém uma referência compartilhada.
Por exemplo, se `handle.cell` aponta para um registro local e `cell.loan`
mantém uma referência fornecida pelo chamador, ler `handle.cell.loan` copia
essa referência. Ela pode viver mais do que ambos os registros. Se o campo selecionado mantiver
uma referência a um inteiro local, o compilador rejeita retorná-lo.

Um campo de tipo soma pode manter uma referência compartilhada fornecida pelo chamador. Para `type Slot is Missing | Held(&Int);`, um setter pode atribuir `self.slot = Slot.Held(input);`. O chamador pode retornar o registro enquanto o referente original estiver vivo. Retorná-lo com uma referência a uma variável local que sai de escopo é um erro de tempo de vida.

Use um tipo proprietário como `Shared<T>` quando o registro precisar manter um
valor vivo além do escopo que o criou. Uma referência emprestada, mesmo
com um parâmetro de tempo de vida explícito, não transfere posse nem
estende o tempo de vida do referente. A limitação de limpeza de recursos acima
ainda se aplica à execução nativa.

## Empréstimo durante a iteração {#borrowing-during-iteration}

Um empréstimo gerenciado criado para o iterando de um `for` termina com o laço quando nenhuma
referência escapa. A coleção pode então ser alterada:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Salvar uma referência de item em uma variável externa ou estrutura de dados mantém sua
fonte emprestada após o laço. Passar a referência através de uma função
não remove essa obrigação. Uma referência para armazenamento temporário de iteração
não pode ser salva em um local que viva mais do que esse armazenamento.

### Empréstimos temporários e tempo de vida de instrução {#temporary-borrows-and-statement-lifetime}

Um empréstimo de um valor temporário é válido quando consumido dentro da mesma instrução
(por exemplo, passar `Text.from("hello").as_bytes()` ou `&['a', 'e', 'i']`
diretamente para uma chamada). Manter um empréstimo vivo após a instrução que criou
seu proprietário temporário é rejeitado com `E312`; vincule primeiro o proprietário a uma variável
nomeada quando o empréstimo precisar abranger instruções posteriores:

```verum
// Válido: empréstimo temporário é consumido dentro da mesma instrução.
let len = Text.from("hello").as_bytes().len();

// Válido: proprietário nomeado vive mais do que a fatia emprestada.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Tomando endereços {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // exige prova
let u: &unsafe Int  = &unsafe x;    // explícito
```

Os operadores de endereço seguem o nível do armazenamento. `&x` de uma variável local
é sempre tomado como `&T`; o compilador pode promovê-lo para `&checked T`
se a análise for bem-sucedida.

## Ponteiros brutos {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Ponteiros brutos podem cruzar fronteiras FFI e ser formados por conversões explícitas de
ponteiro. Eles não carregam um tempo de vida gerenciado; desreferenciá-los é
`unsafe`. Uma conversão não mantém a alocação de origem viva.

Use ponteiros brutos para:
- FFI com APIs C que recebem `void*` / `T*`;
- E/S mapeada em memória (a variante `*volatile` proíbe reordenações do compilador);
- implementação do próprio subsistema de memória.

## Bits de capacidade em referências {#capability-bits-on-references}

A palavra `epoch_caps` de todo `ThinRef` / `FatRef` carrega 8
bits de capacidade extraídos do conjunto de capacidades CBGR:

| Bit | Nome | Significado |
|-----|------|-------------|
| 0 | `READ` | leituras permitidas |
| 1 | `WRITE` | escritas permitidas |
| 2 | `EXECUTE` | alvo é chamável |
| 3 | `DELEGATE` | pode ser entregue a outro contexto |
| 4 | `REVOKE` | detentor pode revogar cópias |
| 5 | `BORROWED` | isto é um empréstimo, não um proprietário |
| 6 | `MUTABLE` | semântica `&mut` |
| 7 | `NO_ESCAPE` | dica de otimização — referência não pode escapar |

Capacidades atenuam-se **monotonicamente**: uma referência `Database with [READ]`
tem `WRITE` limpo e nunca pode recuperá-lo. A atenuação explícita
de referência em tempo de execução (`r.attenuate(Capability.ReadOnly)` e
`r.attenuate(Capability.ReadWrite)`) codifica uma máscara de bits de capacidade CBGR
autoritativa (`READ` ou `READ | WRITE`) tanto no Nível 0 (interpretador VBC)
quanto no Nível 1 (AOT nativo). Atenuar uma referência mutável
para `Capability.ReadOnly` remove a permissão de escrita em `ThinRef`,
`FatRef`, slots projetados e empréstimos de campo expostos, enquanto
atenuar uma referência somente leitura ou já atenuada com
`Capability.ReadWrite` nunca a alarga de volta para gravável. Capacidades
sem suporte (como `WriteOnly` puro ou capacidades de domínio personalizadas)
e máscaras de capacidade forjadas ou desconhecidas são rejeitadas explicitamente na
geração de código, decodificação de bytecode, despacho do Nível 0 e rebaixamento do Nível 1.
Verificações de capacidade em tempo de execução custam um AND + um desvio (~1 ns).

## Protocolo de ponteiros de perigo (hazard pointers) {#hazard-pointer-protocol}

Entre o momento em que um leitor carrega a geração de um `ThinRef` e
o momento em que desreferencia o ponteiro, o alocador poderia liberar o
alvo e incrementar a geração. O CBGR previne essa corrida via
**ponteiros de perigo** (`core/mem/hazard.vr`) e valores `affine` com escopo
`ThinRefGuard<T>` retornados por `ThinRef<T>.try_deref` e
`deref_thin`:

1. Após rejeitar ponteiros nulos e capacidade de leitura ausente, o leitor
   publica o endereço alvo em um slot de perigo por thread com ordenação `SeqCst`
   antes de ler os metadados de alocação.
2. A validação completa de geração e época do CBGR executa em todo nível de execução
   incluindo AOT (sem atalho apenas para nulo).
3. Em caso de sucesso, `try_deref` / `deref_thin` retorna um `ThinRefGuard<T>` `affine`
   com escopo (implementando `Deref<Target = T>`, `as_ref`,
   `as_ptr`, `release` e `Drop`) que retém o slot de perigo publicado
   ao longo de todas as leituras até ser descartado, vinculando estaticamente empréstimos
   derivados ao escopo do guarda.
4. `Heap<T>.drop` e `cbgr_dealloc` coordenam o desligamento através de
   `core/mem/hazard.vr`: a geração é revogada imediatamente enquanto a destruição
   da carga útil e a desalocação física são adiadas se qualquer slot de perigo
   proteger o alvo, recuperando deterministicamente quando o último
   guarda protetor for descartado.

## Opcodes VBC por nível {#vbc-opcodes-per-tier}

Cada nível é rebaixado para uma instrução VBC (Verum Bytecode) distinta para que a decisão de nível
sobreviva por todo o caminho do compilador até o executor:

| Opcode | Hex | Nível | Comportamento em tempo de execução |
|--------|-----|-------|------------------------------------|
| `Ref` | 0x70 | 0 | cria referência gerenciada de Nível 0 (`&src`) |
| `RefMut` | 0x71 | 0 | cria referência mutável gerenciada de Nível 0 (`&mut src`) |
| `Deref` | 0x72 | — | desreferência com validação CBGR (meta `< 15 ns`) |
| `DerefMut` | 0x73 | — | desreferência mutável com validação CBGR |
| `ChkRef` | 0x74 | — | guarda de validação explícita |
| `RefChecked` | 0x75 | 1 | 0 ns — provada segura pelo compilador |
| `RefUnsafe` | 0x76 | 2 | 0 ns — insegura, atestada pelo usuário |
| `DropRef` | 0x77 | — | descartar uma referência (contabilidade) |

O backend deve preservar o nível e o endereço do valor referenciado
ao rebaixar essas instruções. Uma referência para um campo deve
continuar endereçando esse campo quando passada para outra função; seu conteúdo
não substitui seu endereço. Veja
**[Internos do CBGR → opcodes VBC por nível](/pt-br/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Modelo de promoção por análise de escape {#escape-analysis-promotion-model}

A suíte de análise de escape do compilador (`verum_cbgr`) classifica
cada referência em um de quatro estados de escape:

| Estado | Significado | Decisão de nível |
|--------|-------------|------------------|
| `NoEscape` | referência comprovadamente permanece local | → Nível 1 (`RefChecked`) |
| `MayEscape` | inconclusivo | → Nível 0 (`Ref`) |
| `Escapes` | armazenada em local do heap, retornada, etc. | → Nível 0 (`Ref`) |
| `Unknown` | análise falhou | → Nível 0 (`Ref`, conservador) |

Apenas `NoEscape` se qualifica para promoção. A análise de alias por SMT
(`smt_alias_verification.rs`) é invocada quando as análises mais simples são
inconclusivas. Taxa típica de promoção em código idiomático: 60–95 %.

## Exemplo prático — todos os três níveis {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Nível 0 (&T): a referência `data` pode escapar para Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Nível 1 (&checked): o compilador prova que `record` não pode
        // escapar do corpo do laço. Sem sobrecarga de CBGR aqui.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Nível 2 (&unsafe): ponteiro bruto para uma região mapeada em memória.
    // Sabemos que o buffer vive mais que esta chamada porque o chamador
    // mantém o guarda do mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Veja também {#see-also}

- **[Modelo de memória](/pt-br/docs/language/memory-model)** — posse,
  mutabilidade, descartes (`drop`), internos do alocador.
- **[CBGR](/pt-br/docs/language/cbgr)** — como funciona a verificação geracional.
- **[Internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** — layout de
  cabeçalho, sistema de 8 bits de capacidade, suíte de análise em tempo de compilação.
- **[Livro de receitas → referências](/pt-br/docs/cookbook/references)** — quando usar
  cada nível na prática.
