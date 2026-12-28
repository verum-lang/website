---
sidebar_position: 22
title: "Tipos Quantitativos (QTT de Atkey)"
description: "Documentação do Verum: Tipos Quantitativos (QTT de Atkey)."
locale: "pt-br"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/pt-br/docs/verification/quantitative-types"
---

# Tipos Quantitativos — QTT de Atkey em Verum {#quantitative-types-atkey-qtt-in-verum}

> Todo vinculador em Verum pode declarar uma **quantidade** `q ∈ {0, 1, ω}`
> controlando quantas vezes seu corpo pode usar a variável vinculada.
> Os três níveis — *apagado* (0), *linear* (1), *irrestrito* (ω) —
> fornecem um único sistema de tipos que abrange índices fantasma,
> rastreamento de capacidades, linearidade de descritores de arquivo e
> estado fantasma de custo zero.


---

## Início rápido {#quick-start}

Modele a propriedade de recursos de consumo único movendo um valor para uma função consumidora que retorna um novo recibo:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. As três quantidades {#1-the-three-quantities}

A Teoria de Tipos Quantitativos de Atkey 2018 / McBride 2016 particiona
vinculadores em três **classes de recursos**:

| Quantidade | Superfície | Contagem de uso | Presença em tempo de execução | Caso de uso |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | exatamente 0 | apagado | índices fantasma, estado fantasma, parâmetros apenas de especificação |
| `One` | `@quantity(1)` | exatamente 1 | presente em tempo de execução | descritores de arquivo, mutexes, capacidades, transações |
| `Many` | `@quantity(omega)` | qualquer (≥0) | presente em tempo de execução | padrão habitual de programação funcional |

O padrão do núcleo do Verum é `Many` — sem uma anotação explícita de
quantidade, um vinculador é irrestrito, de modo que todo código existente
continua funcionando. A quantidade é *opcional*; usuários que não
precisam de linearidade não pagam nenhuma taxa ergonômica.

---

## 2. Formas de superfície {#2-surface-forms}

### 2.1 Atributo tipado `@quantity(...)` {#2-1-quantity-typed-attribute}

A forma canônica é o atributo `@quantity(...)`, anexado antes de um
parâmetro:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Três formas de superfície são aceitas pelo analisador do atributo `@quantity`:

| Forma | Exemplo | Rebaixamento |
|---|---|---|
| Literal inteiro | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Identificador de caminho | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | analisado via `Quantity.parse` |
| Literal de string | `@quantity("omega")` | analisado via `Quantity.parse` |

Apelidos reconhecidos por `Quantity.parse`:

| Grafia | Resolve para |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Grafias desconhecidas (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) são **rejeitadas** por `QuantityAttr::from_attribute`
(retornando `Maybe.None`) em vez de serem coagidas silenciosamente para
outra quantidade.

### 2.2 Caminhos de rejeição {#2-2-reject-paths}

| Entrada | Resultado |
|---|---|
| `@quantity(2)` | rejeitado — `2` não está em `{0, 1, omega}` |
| `@quantity(affine)` | rejeitado — `affine` é um modificador em *nível de tipo* (veja §6), mas não uma quantidade de vinculador na QTT de Atkey |
| `@quantity` (sem argumentos) | rejeitado — argumento obrigatório ausente |
| `@quantity(0, 1)` | rejeitado — exatamente um argumento é exigido |
| `@inline(0)` | inerte — `from_attribute` retorna `Maybe.None` porque o nome do atributo não é `quantity` |

Cada caminho de rejeição acima é coberto por fixtures de teste do
analisador sintático na suíte de testes de tratamento de atributos do
compilador; portanto, adicionar um novo apelido (ou aceitar uma nova
forma) exige tanto uma alteração de código quanto um teste correspondente.

---

## 3. Exemplos práticos {#3-worked-examples}

### 3.1 Linearidade de descritor de arquivo (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f usado exatamente uma vez — VÁLIDO
    bytes
}

// Sinalizado pelo verificador de uso QTT (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f usado duas vezes
    (a, b)
}

// Sinalizado pelo verificador de uso QTT (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f nunca foi referenciado
}
```

### 3.2 Largura fantasma (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width é um parâmetro `meta` de tempo de compilação (automaticamente Quantity::Zero) —
    // usado no tipo, apagado integralmente do código gerado.
    sha256_of(buf)
}

// Sinalizado pelo verificador de uso QTT (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width tem q=0
                                   // e não pode aparecer em uma posição
                                   // em nível de valor (computacional).
}
```

### 3.3 Padrão (q=ω) {#3-3-default-q-ω}

```verum
// Irrestrito — equivalente a nenhuma anotação.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// O padrão (sem anotação) também é q=ω. Funções existentes permanecem válidas:
public fn id<T>(x: T) -> T { x }    // x tem q=ω implícito
```

### 3.4 Quantidades mistas {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // apagado
    @quantity(1) capability:      Capability, // linear
    @quantity(omega) message:     Message,    // irrestrito
) -> NewState {
    consume(capability);                       // linear: usado uma vez
    log(message);                              // ω: qualquer contagem
    log(message);                              // (ainda válido)
    next(message)                              // (e mais uma vez)
}
```

---

## 4. Imposição e comportamento do front-end {#4-enforcement-current-behavior-and-design}

:::warning{title="Registro no front-end e verificação consultiva de uso"}

`@quantity` é registrado na tabela de atributos conhecidos do analisador
sintático (`crates/verum_fast_parser/src/attr_validation.rs`), de modo que
`@quantity(...)` não dispara um aviso de atributo desconhecido (`W0400`).
Os limites de imposição são:

- **O posicionamento do alvo é irrestrito em `attr_validation.rs`.**
  Colocar `@quantity(...)` em um item que não é parâmetro não é rejeitado
  pela validação de atributos.
- **Argumentos não reconhecidos recaem em `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`)
  retorna `Maybe::None` para grafias desconhecidas ou aridade errada;
  quando a inferência de tipos chama `extract_quantity_from_attrs`
  (`crates/verum_types/src/infer/helpers.rs`), um parâmetro sem um
  `@quantity(...)` analisado válido assume o padrão irrestrito
  (`Quantity::Omega`) sem interromper a compilação.
- **Formas numéricas puras não são analisadas.** `@0` e `@1` falham no
  analisador sintático com `error<E013>: invalid attribute: missing attribute name after @`;
  use a forma de atributo `@quantity(...)`.
- **A verificação de uso no corpo emite avisos consultivos.** Após a
  inferência de tipos do corpo da função (`crates/verum_types/src/infer/modules/function_scope.rs`),
  o compilador registra parâmetros genéricos `meta` como `Quantity::Zero` e
  parâmetros regulares a partir de `@quantity(...)`, percorre instruções e
  expressões finais (`walk_stmt_for_qtt_usage` e `qtt_walker::walk_expr`)
  e valida o uso com `verum_types::qtt_usage::check_usage`. Violações
  (`OverUse`, `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`) são
  emitidas como avisos consultivos de rastreamento, e não como erros rígidos
  de compilação.
:::

Internamente, `verum_types::ty::Quantity` representa `Zero`, `One`, `Omega`,
`AtMost(n)` e `Graded(n)` ao lado de `Type::Quantified { inner, quantity }`.
O rastreador de uso independente em `crates/verum_types/src/qtt_usage.rs`
segue McBride 2016: a composição sequencial soma as contagens observadas em
tempo de execução, a composição por ramificação (`if` / `match`) toma o
máximo do pior caso entre os ramos, e `assert_branches_agree` verifica que
vinculações lineares (`One`) sejam consumidas com a mesma contagem em cada
ramo.

---

## 5. Interação com outros recursos do sistema de tipos {#5-interaction-with-other-type-system-features}

### 5.1 Subtipos de refinamento {#5-1-refinement-subtypes}

A quantidade se compõe ortogonalmente com subtipos de refinamento — a
quantidade rastreia a *contagem de uso*, enquanto o refinamento rastreia o
*predicado de valor*. Ambos podem decorar o mesmo vinculador:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

A verificação de refinamento (`K-Refine` em `verum_kernel`) e o percurso
de uso QTT (`verum_types::qtt_usage`) operam sobre o mesmo nó da AST sem
interação.

### 5.2 Refinamento da capacidade linear {#5-2-refinement-of-the-linear-capability}

Uma capacidade `q=1` com um refinamento restringe o local de uso ainda
mais:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

A disciplina linear garante que a transação seja consumida *exatamente uma
vez* (sem gasto duplo); o refinamento garante que o estado seja `TxState.Open`
na entrada e `TxState.Closed` na saída. A combinação do Verum entrega o que
F\* e Liquid Haskell fazem cada um separadamente.

### 5.3 Segurança de memória CBGR {#5-3-cbgr-memory-safety}

Tipos quantitativos complementam o CBGR (referências geracionais baseadas
em capacidades) em uma camada diferente: o CBGR impõe segurança de memória
*temporal* (sem uso após liberação); a quantidade impõe disciplina de
*recursos* (usar exatamente uma vez). Uma função pode receber tanto uma
referência CBGR quanto um valor linear:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Sistema de contextos {#5-4-context-system}

A quantidade é **independente** do sistema de contextos `using [...]`. Um
vinculador linear pode vir de uma chamada de função vinculada a contexto:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

O grafo de contextos em tempo de execução é inteiramente separado do grafo
de linearidade de vinculadores.

---

## 6. Diferença em relação aos modificadores em nível de tipo `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

O Verum possui *duas* superfícies relacionadas à linearidade, fáceis de
confundir:

| Superfície | Camada | Granularidade | O que rastreia |
|---|---|---|---|
| `type affine Foo is { ... };` (ou `type linear`) | declaração de tipo | por tipo | os valores do tipo `Foo` são consumíveis no máximo uma vez / exatamente uma vez |
| `fn f(@quantity(1) x: T)` | por vinculador | por parâmetro | esta vinculação específica de `x` é exatamente uma vez |

O modificador em nível de tipo (`type affine Foo` ou `type linear Foo`)
restringe o *contrato de destruição do tipo* — todo valor de um tipo
afim carrega a mesma regra de "no máximo uma vez" ao longo de seu tempo de
vida.

A quantidade em nível de vinculador (`@quantity(N)`, conforme esta página)
restringe *este local de uso específico* — parâmetros diferentes da mesma
função podem ter quantidades diferentes mesmo quando seus tipos são
idênticos.

As duas superfícies são **ortogonais** — uma função pode receber um
argumento de tipo afim com `q=ω` (a função usa o valor livremente; o
*chamador* ainda precisa satisfazer a regra global de no máximo uma vez)
ou um tipo não afim com `q=1` (esta ocorrência específica nesta função é
linear; outros locais de chamada com valores desse tipo não são
restringidos).

---

## 7. Fluxo de trabalho na CLI {#7-cli-workflow}

```bash
verum check                          # analisa @quantity(...) e executa o percurso de uso QTT pós-inferência
verum verify                         # executa verificação formal em contratos e refinamentos no projeto
verum verify src/main.vr             # verifica um único arquivo .vr
verum audit --epsilon                # @enact (Actic) é independente da quantidade
```

`verum audit --kernel-rules` enumera as 38 regras de inferência
implementadas por `verum_kernel`; a verificação de uso quantitativo reside
em `verum_types::qtt_usage` como um passo do verificador de tipos, em vez
de uma regra de inferência separada do núcleo.

---

## 8. Lista de leitura {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — o cálculo QTT que a superfície do Verum segue.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — o tratamento operacional
  de `q ∈ {0, 1, ω}` somado às regras de vinculação de padrões usadas pela
  imposição de linearidade no nível do corpo.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interação com tipos dependentes.
- Mai, Y. 2017. *On Strict Linearity.* — a disciplina de linearidade
  (q=1 estritamente, sem relaxamento para afim) que o Verum adota por padrão.

---

## 9. Leituras adicionais sobre Verum {#9-further-verum-reading}

- [Núcleo confiável](trusted-kernel.md) — a camada de invariantes no nível
  do núcleo que se integra à verificação de quantidade no nível do corpo.
- [Reflexão de refinamento](refinement-reflection.md) — subtipos de
  refinamento se combinam ortogonalmente com quantidade.
- [CBGR](../language/cbgr.md) — segurança de memória em tempo de execução;
  complementa a quantidade em uma camada diferente.
