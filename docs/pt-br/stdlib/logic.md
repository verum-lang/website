---
sidebar_position: 6
title: logic
description: "Lógica modal (Kripke), lógica linear e lógica de separação — a metateoria por trás de tipos de sessão, capacidades, modificadores afins e raciocínio sobre formato de heap."
status: partial
status_detail: "core-tests/logic/linear é estável sob o interpretador; core-tests/logic/kripke e core-tests/logic/separation possuem cobertura parcial no interpretador; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/pt-br/docs/stdlib/logic"
---

# `core.logic` — Lógica modal, linear e de separação {#core-logic-modal-and-linear-logic}

Álgebras de termos para três sistemas lógicos usados como metateoria do Verum:

- **Lógica modal de Kripke** (`kripke.vr`) — mundos, acessibilidade,
  modalidades `□ / ◇`. Usada para raciocinar sobre propriedades dependentes
  de estado e pelo verificador de segurança/capacidades.
- **Lógica linear** (`linear.vr`) — conectivos multiplicativos / aditivos /
  exponenciais. Usada para análises de linearidade, tipos de sessão
  e modificadores afins / lineares.
- **Lógica de separação** (`separation.vr`) — proposições sobre o formato do heap,
  conjunção separadora, triplas de Hoare e níveis de capacidade de heap para
  verificação com estado.

A maioria dos códigos de usuário nunca importa este módulo diretamente. Os módulos existem
para que as *especificações* nas quais o compilador Verum se apoia sejam elas próprias
expressas em Verum, prováveis pelo compilador e disponíveis para
códigos de usuário com uso intensivo de provas que desejem raciocinar sobre esses sistemas.

| Arquivo | O que há nele |
|---|---|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, predicados de quadro, auxiliares de visualização em grafo |
| `linear.vr` | `LinForm`, construtores inteligentes, predicados estruturais, normalizador NNF, utilitários estruturais |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, construtores inteligentes, predicados de classificação |

### Escolhendo um submódulo de lógica {#choosing-a-logic}

| Submódulo | Conectivos / Objetos principais | Uso principal no Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Propriedades dependentes de estado, acessibilidade de capacidades, axiomas de quadro modal |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, negação linear) | Consumo de recursos, raciocínio `affine`/`linear`, tipos de sessão |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Pegadas disjuntas de heap, posse de ponteiros, verificação com estado |

## Início rápido {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Semântica de Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Quadros {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Construtores inteligentes
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Um **quadro de Kripke** é um conjunto de mundos mais uma relação binária de
acessibilidade. `World`, `KripkeEdge` e `KripkeFrame` implementam todos
`Clone`. Fórmulas modais são avaliadas **em um mundo**. O módulo também
fornece auxiliares de conversão para visualização em grafo (`kripke_edge_to_graph`,
`kripke_edges_as_graph` e `kripke_out_edges`) que projetam arestas de Kripke
para `core.collections.graph.Edge<World, ()>`.

### Valorações {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Use `world_fact` para atribuir um valor de verdade a um átomo em um mundo específico.
Um fato ausente é avaliado como `false`.

### Fórmulas {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // átomo proposicional p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — necessariamente
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — possivelmente

// Construtores inteligentes — envolvem filhos em Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Avaliação {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` é verdadeiro em `w` se e somente se φ for verdadeiro em **todo** mundo acessível a partir de
  `w`.
- `◇φ` é verdadeiro em `w` se e somente se φ for verdadeiro em **algum** mundo acessível a partir de
  `w`.

### Classes de quadros {#frame-classes}

| Classe | Axioma | Restrição de acessibilidade |
|---|---|---|
| K | (nenhum) | Sem restrição — lógica modal base. |
| D | □p → ◇p | Serial — todo mundo vê pelo menos um mundo. |
| T | □p → p | Reflexivo — todo mundo vê a si mesmo. |
| B | p → □◇p | Simétrico. |
| 4 | □p → □□p | Transitivo. S4 = T + 4. |
| 5 | ◇p → □◇p | Euclidiano. |
| S5 | (T + B + 4) | Relação de equivalência — universal. |

O verificador de capacidades do Verum usa **S4** para raciocinar sobre
evidências que crescem monotonicamente.

### Exemplo {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Lógica linear — `linear.vr` {#linear-logic-linear-vr}

### Conectivos {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // átomo proposicional
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — conjunção multiplicativa ("MTensor" para evitar colisão com `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — disjunção multiplicativa
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — conjunção aditiva ("escolha um")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — disjunção aditiva ("um de")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — exponencial (reutilizável)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — dual exponencial
    | One                                                               // 1       — unidade multiplicativa
    | Bottom                                                            // ⊥       — unidade de ⅋
    | Top                                                               // ⊤       — unidade de &
    | Zero                                                              // 0       — unidade de ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — negação involutiva
```

---

## Construtores inteligentes {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Conectivo derivado: A ⊸ B := A^⊥ ⅋ B (implicação linear)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Predicados {#predicates}

```verum
// Verdadeiro se e somente se f for OfCourse (!A), WhyNot (?A) ou Top (⊤) — admite
// tanto enfraquecimento quanto contração na lógica linear clássica.
public fn is_unrestricted(f: LinForm) -> Bool;

// Delega para is_unrestricted(f); classifica as mesmas três formas.
public fn is_weakenable(f: LinForm) -> Bool;
```

Uma proposição é **linear** por padrão (deve ser usada exatamente uma vez).
Em `core.logic.linear`, tanto `is_unrestricted` quanto `is_weakenable`
retornam `true` para as mesmas três formas:
- `!A` (`OfCourse`) — modalidade exponencial que admite enfraquecimento e contração.
- `?A` (`WhyNot`) — modalidade exponencial dual que admite enfraquecimento e contração.
- `⊤` (`Top`) — verdade aditiva, que absorve qualquer contexto ao redor.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), átomos simples e todos os outros
conectivos retornam `false`.

---

## Dualidades de De Morgan {#de-morgan-dualities}

A lógica linear possui dualidade perfeita via `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## Normalizador NNF + utilitários estruturais {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` reescreve toda fórmula para a **forma normal de negação** —
  todo construtor `Dual` envolve apenas um `Atom`; todo outro
  conectivo aparece com argumentos positivos (não dualizados). A
  função aplica as reescritas de De Morgan / involutividade acima.
  Idempotente: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` é o predicado de pós-condição.
- `lin_eq` é a igualdade **estrutural** na árvore de construtores
  (LinForm não possui ligadores). Para equivalência semântica, normalize
  ambos os lados com `lin_to_nnf` primeiro.
- `lin_size` conta conectivos não folha (cada conectivo binário
  contribui com 1; cada modalidade unária contribui com 1; átomos /
  unidades contribuem com 0). Use como métrica de terminação para busca
  de provas.
- `lin_atom_count` — número de folhas `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g é igual a lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Validade em quadro + predicados de correspondência axiomática (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // axioma D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // axioma T
public fn is_transitive(f: KripkeFrame) -> Bool;   // axioma 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // axioma B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // axioma 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` e `semantically_equivalent` emprestam a
fórmula e o modelo (`&KripkeFrame`, `&Valuation`, `&ModalForm`), de modo que a
mesma fórmula possa ser verificada entre mundos e comparada com outras
fórmulas. A igualdade estrutural (`PartialEq` / `Eq` em `ModalForm`)
compara os operadores, átomos e filhos ordenados. A equivalência semântica
verifica os valores de verdade em cada mundo do modelo fornecido.

`valid_in_frame` eleva o `evaluate` por mundo para um julgamento em nível de
quadro de "vale em todo mundo". Os predicados de propriedade de quadro
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`,
`is_euclidean` e `is_s5`) recebem `KripkeFrame` por valor e
correspondem aos axiomas modais na tabela acima — verificar
`is_s5(f)` (reflexivo, transitivo e simétrico) identifica um modelo
S5.

---

## Lógica de separação — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` expõe a superfície proposicional para
raciocínio sobre o formato do heap: heap vazio (`emp`), aponta-para unitário
(`addr ↦ value`), conjunção separadora (`P ∗ Q`), conjunção estável no
heap (`P ∧ Q`), proposições puras, predicados nomeados, triplas de Hoare
e níveis de capacidade de heap.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` retorna `true` para `Read`, `Write` e `Own`, e `false`
  para `NoCap`. `can_write` retorna `true` apenas para `Write` e `Own`.
- `is_pure` retorna `true` para `HeapPredicate.Pure` e recursivamente para
  `HeapPredicate.And` quando ambos os conjuntos são puros.
- `linear_to_separation` é atualmente um stub que sempre retorna
  `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Conexão com o sistema de tipos do Verum {#connection-to-verum-s-type-system}

- **Tipos afins** (`type affine T is …`) correspondem a proposições
  sem modalidades `!`/`?`, mas com enfraquecimento (podem ser descartados).
- **Tipos lineares** (`type linear T is …`) correspondem a proposições
  lineares estritas (exatamente uma vez).
- **Tipos de sessão** são codificados como proposições da lógica linear — `Send`
  torna-se `!`, `Recv` torna-se `?`, `Offer` torna-se `&`, `Select`
  torna-se `⊕`.
- **Capacidades de contexto** (`Database with [Read]`) usam a ordenação de
  subconjunto que o `&` da lógica linear induz.

---

## Exemplo {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Um recurso que pode ser lido ou escrito, mas apenas uma vez.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Equivalente em Verum a:
    //   Database with [Read] & Database with [Write]

    // Seu dual: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("prometer atender a uma requisição de leitura ou a uma de escrita")
    let _req = lin_dual(read_or_write);
}
```

---

## Veja também {#see-also}

- **[concorrência → tipos de sessão](/pt-br/docs/stdlib/concurrency#session-types-session-vr)** — a leitura em lógica linear dos protocolos de canal.
- **[Linguagem → tipos → afins](/pt-br/docs/language/types#affine-types)** — os modificadores `affine` / `linear` em nível de usuário.
