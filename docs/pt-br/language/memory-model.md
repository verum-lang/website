---
sidebar_position: 10
title: "Modelo de memória"
description: "O modelo de memória de Verum — padrões de cópia por valor, propriedade afim e linear opcional, referências CBGR em três níveis, semântica de cópia de valor e arquitetura do alocador."
locale: "pt-br"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/pt-br/docs/language/memory-model"
---

# Modelo de memória {#memory-model}

O modelo de memória de Verum é projetado em torno de uma pergunta: **como
obter segurança de memória garantida sem malabarismos com tempos de vida
desde o primeiro dia?**

## O modelo mental do primeiro dia {#the-day-1-mental-model}

Três regras cobrem quase todo programa Verum que você escreve:

1. **Valores comuns são copiados por valor.** Números, registros (`Point`),
   `List<T>` e `Text` são irrestritos — atribuir `let b = a` ou passar `a`
   para uma função preserva `a` com armazenamento próprio independente.
   Você não luta contra um verificador de empréstimos (`borrow checker`)
   para escrever código do dia a dia.
2. **Alocação em heap e propriedade de uso único são explícitas e
   opcionais.** Use `Heap<T>` para alocação única no heap, `Shared<T>` para
   propriedade compartilhada com contagem atômica de referências e
   `type affine` / `type linear` quando um recurso (descritor de arquivo,
   socket, transação) não puder ser duplicado ou descartado
   silenciosamente.
3. **Referências existem em três níveis.** O padrão é `&T` (Nível 0,
   verificado por geração CBGR, orçamento-alvo de `< 15 ns`, sem
   anotações de tempo de vida necessárias). A análise de escape promove
   automaticamente referências que não escapam para `&checked T` (Nível 1,
   `0 ns`). Reserve `&unsafe T` (Nível 2, `0 ns`) para provas manuais de
   segurança dentro de código `unsafe`.

```verum
type Point is { x: Float, y: Float };          // irrestrito: cópia por valor
type affine FileHandle is { fd: Int };         // opcional: recurso somente movimentação

fn distance_sq(p: &Point) -> Float {           // empréstimo Nível 0 (&T) — promovido quando não escapa
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // cópia de valor: a e b são independentes
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b não é afetado

    let d = distance_sq(&b);                   // empréstimo sem copiar
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // proprietário único no heap
    let shared: Shared<Point> = Shared.new(a); // proprietário com contagem atômica de referências
    let shared2 = shared.clone();              // compartilha a mesma alocação
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Para as regras de nível mais baixo em VBC (Verum Bytecode)/LLVM por trás
desses três pilares, consulte
**[Internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** e o
**[Contrato de Cópia de Valor](/pt-br/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Propriedade e valores {#ownership-and-values}

Copiar um valor, emprestá-lo e transferir um recurso seguem contratos
distintos. `Heap<T>` declara propriedade única de uma alocação; `Shared<T>`
fornece múltiplos identificadores proprietários para a mesma alocação. Uma
referência toma acesso emprestado e não se torna proprietária quando copiada.

### Profundidade de cópia {#copy-depth}

O **[Contrato de Cópia de Valor](/pt-br/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
segue a propriedade declarada. Uma cópia tipada suportada duplica
componentes próprios enquanto preserva o empréstimo e o compartilhamento
explícitos:

| Valor sendo copiado | Contrato de profundidade de cópia |
|---------------------|-----------------------------------|
| Escalar ou texto imutável | Preserva o valor. |
| Registro, variante ou tupla | Armazenamento independente, com campos próprios copiados de acordo com suas declarações. |
| Array fixo | Elementos independentes, cada um copiado de acordo com seu tipo declarado. |
| Armazenamento de coleção suportado (`List<T>`, `Map<K, V>`, `Deque<T>`) | Armazenamento de suporte independente com cópias dos elementos próprios inicializados. |
| Referência (`&T`, `&mut T`, …) | Outra referência para o mesmo referente; copiá-la não estende o tempo de vida do referente. |
| `Shared<T>` | Outro identificador proprietário para a mesma alocação, com um incremento na contagem de referências fortes. |

Por exemplo, um registro copiado possui seu registro aninhado de forma
independente:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Um campo próprio declarado como `P.Output` obtém suas regras de cópia e
limpeza da implementação selecionada para `P`. Se `Output` for um registro,
seus campos recebem armazenamento independente quando o valor envolvente é
copiado. Se `Output` for afim, o valor envolvente também exige uma
transferência. Informações ausentes ou ambíguas sobre tipos associados
impedem o runtime de autorizar uma cópia.

Um campo de referência ou identificador compartilhado mantém seu limite
explícito de compartilhamento. Copiar um grafo de objetos arbitrário não é,
portanto, um instantâneo profundamente isolado. O runtime rejeita ciclos
através de armazenamento próprio e impõe limites de trabalho e alocação. Ele
não percorre ponteiros brutos arbitrários nem aceita silenciosamente
declarações de propriedade ausentes.

Recursos de uso único seguem a
**[disciplina afim ou linear](/pt-br/docs/language/linearity)** do tipo.
Essas regras não autorizam duplicar um recurso exclusivo nem criar uma
segunda obrigação de destruição. Os limites de código-fonte suportados e as
limitações atuais são descritos [abaixo](#move-vs-copy).

## Referências: os três níveis {#references-the-three-tiers}

### `&T` — gerenciada (Nível 0, padrão) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **O que é**: uma referência verificada por CBGR (referências geracionais
  baseadas em capacidades).
- **Tamanho**: 16 bytes (`ThinRef<T>`) para tipos com tamanho conhecido;
  32 bytes (`FatRef<T>`) para tipos sem tamanho fixo (fatias, `dyn`) e
  empréstimos interiores.
- **Custo-alvo**: uma validação de geração/época por desreferenciamento,
  com orçamento de projeto `< 15 ns` (eliminada para `0 ns` sempre que a
  análise de escape a promove para o Nível 1).
- **Segurança**: uso após liberação (`use-after-free`) e dupla liberação
  (`double-free`) são detectados em tempo de execução.

Este é o padrão. Recorra a `&T` primeiro e deixe o compilador promover
automaticamente referências que não escapam.

### `&checked T` — verificada pelo compilador, custo zero (Nível 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **O que é**: uma referência que o compilador provou estaticamente que
  não pode ficar pendente.
- **Tamanho**: 8 bytes (largura de ponteiro).
- **Custo em tempo de execução**: `0 ns`.
- **Como você obtém uma**: a análise de escape promove `&T` para
  `&checked T` automaticamente onde quer que consiga provar a segurança.
  Você também pode escrever `&checked T` explicitamente quando quiser que o
  compilador imponha essa prova ou rejeite o código.

### `&unsafe T` — não verificada, custo zero (Nível 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **O que é**: uma referência não verificada apoiada por uma prova manual
  de segurança.
- **Tamanho**: 8 bytes.
- **Custo em tempo de execução**: `0 ns`.
- **Segurança**: garantida pelo programador — desreferenciar exige um
  bloco `unsafe`.

Usada para FFI, alocadores e laços internos onde o invariante se mantém por
razões fora do alcance da análise de escape.

### Escolhendo um nível {#choosing-a-tier}

```text
seguro por padrão:      use &T
crítico em velocidade:  use &T, deixe a análise de escape promover para &checked T (ou escreva &checked T para fixar)
FFI / provas manuais:   use &unsafe T dentro de unsafe, com um comentário // SAFETY:
```

Consulte **[Referências](/pt-br/docs/language/references)** e
**[Internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** para regras
completas de coerção de nível, opcodes VBC e detalhes da análise de escape.

## Mutabilidade {#mutability}

Referências são imutáveis por padrão. Variantes mutáveis:

```verum
&mut T            // referência gerenciada mutável (Nível 0)
&checked mut T    // referência verificada mutável (Nível 1)
&unsafe mut T     // referência insegura mutável (Nível 2)
```

**Regras de aliasing**:

- Múltiplas referências `&T` podem coexistir — leituras são livremente
  compartilháveis.
- Uma referência `&mut T` é exclusiva — enquanto ela existir, nenhuma outra
  referência ao mesmo valor pode existir.

Esses são requisitos de aliasing. Uma verificação de geração estabelece a
vivacidade para o acesso que valida; ela não estabelece por si só acesso
exclusivo nem limpeza correta de recursos. Consulte
**[Referências → Tempo de vida de recurso](/pt-br/docs/language/references#resource-lifetime)**
para as limitações atuais de tempo de vida.

## Ponteiros brutos {#raw-pointers}

```verum
*const T        // ponteiro bruto imutável
*mut T          // ponteiro bruto mutável
*volatile T     // leitura volátil (MMIO)
*volatile mut T // escrita volátil (MMIO)
```

Ponteiros brutos são endereços puros — sem metadados de tamanho, sem tempo
de vida, sem verificação de geração. Eles interoperam com C por meio de
blocos `extern "C"` e `ffi`; desreferenciar exige `unsafe`.

Um ponteiro de elemento retornado por um auxiliar mantém sua posição em um
array de registros. Para um registro com múltiplos campos `Reading`, ler ou
escrever um campo através de `*mut Reading` atinge esse campo do elemento
selecionado, e `*const Reading` permite ler os campos.

Em compilações nativas no macOS, `ptr_write` genérico pode deixar um
registro com múltiplos campos parcialmente inicializado quando seu destino
vem de `base.offset(i)`. Atribuições individuais de campos no elemento
alocado inicializam o registro de forma confiável em ambos os níveis de
execução.

## Alocação no heap {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // incrementa a contagem atômica de referências
```

- **`Heap<T>`** — alocação única e própria no heap.
- **`Shared<T>`** — alocação compartilhada rastreada por CBGR com contagem
  atômica de referências.

Tanto `Heap<T>` quanto `Shared<T>` funcionam no interpretador VBC e na
execução nativa AOT.

## Drops e destrutores {#drops-and-destructors}

O protocolo `Drop` define a limpeza de um valor próprio:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

A propriedade correta de recursos determina qual escopo ou chamada
consumidora é responsável pela limpeza. Copiar um valor ou passar um
argumento por valor não estabelece por si só um novo proprietário com um
destrutor independente. O compilador de bytecode oferece suporte a retornos
afins explícitos a partir de uma variável local direta comprovada e de
construtores agregados recém-criados suportados. Uma transferência de
propriedade para um argumento de função ou método não prova a propriedade
de seu resultado: retornar esse resultado, inclusive dentro de outro
construtor, é recusado até que o produtor do resultado portador do recurso
seja estabelecido. Um resultado irrestrito ainda pode ser retornado enquanto
o chamador limpa suas variáveis locais restantes. Limpezas adiadas ou que
escapam também restringem esses caminhos de retorno. A destruição geral de
objetos próprios nativos permanece sujeita às
**[limitações de tempo de vida de recurso](/pt-br/docs/language/references#resource-lifetime)**.

## Movimentação vs cópia {#move-vs-copy}

Para valores comuns copiáveis, uma cópia suportada a partir de um local
nomeado mantém a origem disponível: `let b = a` dá a `b` seu próprio valor
externo. Um temporário recém-criado é transferido diretamente sem uma cópia
extra. Essa distinção é separada do protocolo `Copy` e da transferência de
recursos `affine` ou `linear`; a ausência de `Copy` não significa que toda
atribuição ou argumento mova automaticamente a propriedade.

Atribuir por meio de uma referência mutável substitui o valor no slot do
chamador. Em `*slot = next`, a substituição torna-se visível antes da
execução do destrutor do proprietário antigo, e o novo proprietário é
destruído quando seu próprio tempo de vida termina. Isso também se aplica
quando outra função encaminha a referência. Sobrescrever um valor `linear`
ativo perderia sua obrigação pendente, então o verificador rejeita essa
atribuição, inclusive através de um campo.

Um `.clone()` explícito segue o contrato de clonagem do tipo selecionado.
Para um registro comum sem método `clone` declarado, o verificador
inspeciona os tipos de seus campos antes de permitir que a VM copie o
registro externo. Uma referência exclusiva, um recurso afim ou um registro
aninhado com armazenamento gravável impedem esse clone implícito. Para dar a
um valor aninhado um proprietário independente, defina um método `clone` que
construa o valor externo e copie seus campos próprios. Um método declarado
com receptor mutável exige acesso exclusivo. A clonagem campo a campo ainda
preserva os limites explícitos de compartilhamento: clonar `Shared<T>`
retém a mesma célula, e copiar uma referência retém o mesmo referente.
Consulte **[Derivações → Clone](/pt-br/docs/language/meta/derives#clone)**
para as regras separadas do gerador de derivações.

Chamadas síncronas de código-fonte com declarações completas de parâmetros
estabelecem um proprietário na fronteira do argumento. Locais copiáveis
retêm o proprietário de seu chamador por meio de uma cópia de valor
declarada; valores afins transferem propriedade e temporários recém-criados
passam diretamente. Tanto parâmetros de valor imutáveis quanto mutáveis são
limpos no retorno. Um parâmetro retornado mantém sua obrigação, enquanto um
campo ou elemento retornado é copiado antes de o parâmetro envolvente ser
limpo. Referências e endereços brutos não transferem propriedade de seu
referente.

O interpretador copia funções e closures vazias, inclusive aquelas
armazenadas em registros e variantes, somente após verificar o produtor
real, a assinatura semântica e o recibo de ambiente ativo; um tipo de
função por si só é insuficiente. Cópias e chamadas locais nativas também
exigem o produtor exato de ambiente vazio; sobrescritas de registradores,
junções de fluxo de controle e operações intervenientes que invalidem essa
informação não podem reutilizá-la. Corpos de closure declaram explicitamente
seu ambiente e seus parâmetros de usuário, independentemente de seus nomes
gerados.

**Limites de implementação:** alguns argumentos de coleção interceptados
pelo runtime e caminhos de inicialização repetida ainda usam produtores de
cópia mais antigos. Copiar um chamável dentro de um agregado nativo
permanece sem suporte porque sua carga útil ainda não retém a evidência de
produtor necessária. Ambientes de chamáveis capturados sem um ciclo de vida
de propriedade comprovado são recusados durante a cópia e a limpeza de
parâmetros próprios. A limpeza nativa de chamáveis ainda exige um recibo de
propriedade de ambiente. Convenções de chamada de arquivo incompatíveis são
recusadas antes da execução do corpo selecionado; uma declaração por si só
não certifica a limpeza. Esses limites não qualificam todas as APIs de
coleção, ciclos de vida de closures ou destruição nativa.

A limpeza de parâmetros também não prova tempos de vida de referência. O
verificador pode aceitar uma referência a um parâmetro por valor armazenada
em estado de propriedade do chamador; isso não estende o tempo de vida do
parâmetro. Uma API que promete isolamento de instantâneo deve declarar como
referências, identificadores compartilhados e componentes aninhados mutáveis
são tratados; nem um `.clone()` genérico nem uma cópia externa bem-sucedida
estabelecem essa promessa.

Para a especificação completa de rebaixamento (`lowering`) entre VBC e LLVM,
consulte o
**[Contrato de Cópia de Valor](/pt-br/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
e o
**[Contrato de Referência Retornada](/pt-br/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Resumo {#summary}

| Conceito | Sintaxe | Propriedade / custo em tempo de execução |
|----------|---------|------------------------------------------|
| Valor comum | `let b = a;` | Cópia por valor (armazenamento próprio independente) |
| Tipo afim / linear | `type affine T`, `type linear T` | Somente movimentação / consumo obrigatório em tempo de compilação (`0 ns`) |
| Referência gerenciada (Nível 0) | `&T`, `&mut T` | Meta de verificação CBGR `< 15 ns` (`0 ns` se promovida) |
| Referência verificada (Nível 1) | `&checked T`, `&checked mut T` | `0 ns` (comprovada segura pelo compilador) |
| Referência insegura (Nível 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (prova manual em `unsafe`) |
| Ponteiro bruto | `*const T`, `*mut T` | `0 ns`, exige `unsafe` |
| Alocação única no heap | `Heap<T>` | 1 alocação no heap + cabeçalho CBGR |
| Identificador compartilhado no heap | `Shared<T>` | 1 alocação no heap + contagem atômica de referências |

## Internos da alocação {#allocation-internals}

O design de alocação nativa usa um **alocador inspirado no mimalloc** com
três escalas hierárquicas para `Heap<T>`, `Shared<T>` e armazenamento de
suporte de coleções. A alocação gerada em AOT segue a
**[arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)**
(chamadas de sistema diretas do SO no Linux/FreeBSD, `libSystem` no macOS,
`kernel32`/`ntdll` no Windows). O interpretador host pode usar bibliotecas
do host preservando a mesma semântica de valores e tempos de vida. A
estrutura abaixo descreve o modelo de alocação em vez de uma ABI de
representação estável.

### Hierarquia em três níveis {#three-tier-hierarchy}

```text
Heap (local à thread)  →  Segmento (32 MiB)  →  Página (64 KiB / 512 KiB)
```

- **Heap** — por thread, armazenado em um slot de contexto TLS. Possui 73
  filas de páginas mais um array de acesso direto para alocações ≤ 1 KiB.
  Sem bloqueios no caminho rápido.
- **Segmento** — um bloco de 32 MiB respaldado por um `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Rastreia quais de
  suas 512 fatias de 64 KiB estão confirmadas (`committed`) e quais estão
  agendadas para purga.
- **Página** — uma única classe de tamanho por página. Três listas livres:
  local à thread (`free`), local adiada (`local_free`) e entre threads
  (`xthread_free`, atômica).

### 73 classes de tamanho (4 subcompartimentos por oitava) {#73-size-classes-12-5-spacing}

| Intervalo        | Classes | Espaçamento |
|------------------|---------|-------------|
| 8 – 64 B         | 8       | compartimentos exatos de 8 bytes |
| 80 – 1 024 B     | 16      | logarítmico, 4 compartimentos por oitava |
| 1 280 B – 64 KiB | 24      | logarítmico, 4 compartimentos por oitava |
| 80 KiB – 4 MiB   | 24      | logarítmico, 4 compartimentos por oitava |
| 5 MiB            | 1       | maior compartimento regular (`5 242 880` B) |
| > 5 MiB          | —       | compartimento `huge` — segmento dedicado |

Classes de alocação:

| Classe | Tamanho   | Tamanho da página |
|--------|-----------|-------------------|
| small  | ≤ 8 KiB   | 64 KiB |
| medium | ≤ 64 KiB  | 512 KiB |
| large  | ≤ 5 MiB   | dedicado |
| huge   | > 5 MiB   | segmento dedicado |

### Caminho rápido (~7 instruções) {#fast-path-7-instructions}

Para uma alocação pequena, a sequência é: carregar `CURRENT_HEAP` do TLS,
indexar o array de acesso direto pelo tamanho em palavras, desempilhar a
cabeça da lista livre local à thread e incrementar `used`. Sem operações
atômicas, sem bloqueios, sem chamadas de sistema.

### Liberações entre threads {#cross-thread-frees}

Liberar um bloco cuja thread proprietária não é a atual empurra o bloco
para `page.xthread_free` com um único CAS. A thread proprietária drena essa
lista de forma preguiçosa na próxima vez que alocar a partir daquela página.
Isso mantém os caminhos de liberação simétricos sem fazer uma linha de cache
ricochetear a cada liberação.

### Abandono de segmentos {#segment-abandonment}

Quando uma thread termina, seus segmentos são **abandonados** em vez de
imediatamente liberados — seu `thread_id` é definido como 0. Outra thread
que desaloca um bloco em um segmento abandonado pode reivindicar a
propriedade via CAS e recuperar as páginas ativas do segmento para o seu
próprio heap.

### Purga preguiçosa {#lazy-purging}

Quando uma página fica vazia, suas fatias são adicionadas a uma
`purge_mask` com um carimbo de tempo. Uma passagem de purga emite
`madvise(MADV_FREE)` (Linux), `MADV_FREE` (macOS) ou
`VirtualFree(MEM_DECOMMIT)` (Windows) após decorrida a janela de carência de
10 ms, mantendo a memória do conjunto de trabalho residente durante picos
transitórios de alocação.

### Integração com CBGR {#cbgr-integration}

A alocação retorna uma tripla `(ptr, generation, epoch)`:

- **`ptr`** identifica o slot,
- **`generation`** é a geração base da página somada ao contador de geração
  do bloco,
- **`epoch`** é a época armazenada quando a página é inicializada (uma
  alocação `huge` dedicada usa a geração e a época no cabeçalho do seu
  segmento).

Uma `ThinRef<T>` armazena `(ptr, generation, epoch_caps)` em 16 bytes
(`FatRef<T>` tem 32 bytes para referências sem tamanho fixo e referências
interiores). No desreferenciamento, o caminho de validação carrega
atomicamente a palavra combinada de `generation` e `epoch` do cabeçalho de
alocação e dispara uma armadilha (`trap`) se qualquer uma tiver avançado.
Liberar um bloco incrementa a geração do seu slot, de modo que qualquer
referência pendente detecta a incompatibilidade em seu próximo
desreferenciamento.

### Metas de desempenho {#performance-targets}

| Operação                             | Orçamento-alvo |
|--------------------------------------|----------------|
| Alocação pequena, caminho quente     | `< 20 ns` |
| Alocação pequena, fria (nova página) | `< 100 ns` |
| Alocação grande                      | `< 5 µs` |
| Liberação local à thread             | `< 15 ns` |
| Liberação entre threads              | `< 50 ns` |
| Validação de desref. CBGR            | `< 15 ns` (`0 ns` quando promovida para `&checked T`) |
| Sobrecarga de memória                | `< 5 %` |

Escalabilidade: caminhos rápidos locais à thread executam sem contenção
até ~32 núcleos; além disso, a recuperação de segmentos abandonados domina.

## Veja também {#see-also}

- **[Modelo mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)** — padrões de cópia por valor e referências em três níveis em um relance.
- **[Referências](/pt-br/docs/language/references)** e **[CBGR](/pt-br/docs/language/cbgr)** — guias voltados ao usuário sobre referências e CBGR.
- **[Linearidade](/pt-br/docs/language/linearity)** — tipos de recursos subestruturais `affine` e `linear`.
- **[Internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** — cabeçalhos, bits de capacidade, passagens de análise de escape e opcodes VBC.
- **[Contratos de intrínsecos, cópia de valor e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — contratos de cópia de valor e referência retornada em VBC/LLVM.
- **[Níveis de runtime → custos de memória](/pt-br/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — contabilização de custos do alocador entre níveis de runtime.
