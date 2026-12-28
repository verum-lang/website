---
sidebar_position: 27
title: DSL de Provas
description: "Teoremas, lemas, táticas e provas calculacionais em Verum."
locale: "pt-br"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/pt-br/docs/language/proof-dsl"
---

# A DSL de Provas {#the-proof-dsl}

A DSL de provas do Verum é a superfície em nível de linguagem para verificação
formal além de tipos de refinamento e cláusulas `ensures`. Ela permite enunciar e
provar teoremas diretamente no código-fonte, escrever táticas personalizadas e extrair
certificados verificáveis por máquina.

Esta página documenta a sintaxe e a semântica de `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc` e provas estruturadas
(`have`/`show`). Para o catálogo de táticas, veja
**[reference/tactics](/pt-br/docs/reference/tactics)**. Para saber como o motor
escolhe um backend, veja
**[verification/smt-routing](/pt-br/docs/verification/smt-routing)**.

:::caution{title="O corpo de uma tactic é analisado sintaticamente, mas não verificado"}

A resolução de nomes e a verificação de tipos não entram no corpo de uma
`tactic`. As mesmas duas linhas são recusadas dentro de `fn` e aceitas
dentro de `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // aceito, rc=0
    let best: Int = "not an int";                 // aceito, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Apenas danos sintáticos são capturados — o parser de fato entra no corpo. Portanto, um
`verum check` limpo em um arquivo que contém uma tática não diz nada sobre
a que o corpo da tática se refere nem se seus tipos combinam. Leia os
corpos nesta página como ilustrações da forma e não espere
ajuda do compilador ao escrever os seus próprios.

:::

## Início rápido {#quick-start}

Enuncie um `theorem` e um `lemma` resolvidos automaticamente com `proof by auto`,
junto com uma `fn main()` executável verificando as identidades em inteiros concretos:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Cinco formas de declaração {#five-declaration-forms}

### `theorem` — a forma canônica {#theorem-the-canonical-form}

Um teorema é uma proposição nomeada com uma prova.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- A lista de parâmetros fornece as variáveis universalmente quantificadas.
- `requires` / `ensures` enunciam as pré e pós-condições.
- Se `: P` seguir uma ou mais cláusulas `ensures`, a prova deve estabelecer cada pós-condição e `P` sob as mesmas suposições.
- O corpo `proof` é o termo de prova — uma expressão de tática, um termo
  explícito ou um bloco estruturado.

### `lemma` — resultados auxiliares {#lemma-auxiliary-results}

Sintaticamente idêntico a `theorem`; destina-se a auxiliares usados apenas
dentro de outras provas. Lemas participam da busca de táticas
(`auto`, `blast`, `smt`) quando seu nome está no escopo.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — suposições não provadas {#axiom-unproven-assumptions}

Um `axiom` enuncia uma proposição sem prova. O compilador a aceita;
a estratégia de verificação **certified** recusa-se a terminar em uma prova
que dependa transitivamente de axiomas (de modo que o uso de axiomas é visível e
auditado).

O corpo de um axioma é sua proposição afirmada — universalmente
quantificada sobre os parâmetros. `ensures` é a forma canônica de
escrevê-la:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  E  0 + a == a  E  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semântica:

| Cláusulas presentes             | Proposição afirmada                  |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (legado)   | `R₁ ∧ … ∧ Rₖ` (tratado como ensures) |
| Nenhuma                         | `true`                               |

Use com moderação — cada axioma é uma brecha no modelo de confiança.

#### Axiomas em nível de protocolo {#protocol-level-axioms}

Axiomas podem residir dentro do corpo de um protocolo. Eles passam a fazer parte da
**teoria** do protocolo — todo bloco `implement` para esse protocolo
carrega uma obrigação de prova para cada axioma, impondo a
leitura de teoria de modelos do protocolo:

> Um bloco `implement P for T` **é** um modelo da teoria `P` se e somente se
> todo axioma de `P` vale para as operações concretas de `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Durante a verificação, todo bloco `implement P for T` instancia cada axioma de
`P` contra as operações concretas de `T` e os verifica com falha fechada (*fail-closed*):

- Cláusulas explícitas `proof <name> by <tactic>;` dentro do bloco `implement`
  devem corresponder a um axioma declarado de `P` (nomes desconhecidos são rejeitados) e fechar
  todos os subobjetivos sem `admit`/`sorry` não permitidos.
- Axiomas de protocolo sem uma cláusula `proof` explícita são descarregados
  automaticamente pelo backend de verificação (`auto`), refutando implementações
  que violam as leis com um contraexemplo em vez de aceitá-las silenciosamente.

### `corollary` — consequências {#corollary-consequences}

Um corolário enuncia uma consequência como uma proposição explícita ou pós-condição.
Sua prova usa os mesmos mecanismos verificados de um teorema ou lema; o nome
por si só não introduz suposições nem dependência em outra declaração.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — estratégias de prova personalizadas {#tactic-custom-proof-strategies}

Uma tática definida pelo usuário compõe táticas existentes em novas:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Táticas nomeadas podem então aparecer em posições `by` em qualquer lugar:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Táticas são **genéricas**, **tipadas** e **estruturadas**. Uma única
declaração de tática pode:

- abrir variáveis de tipo — `tactic category_law<C>() { … }`,
  invocada com `category_law<F.Source>()`;
- receber parâmetros tipados com valores padrão — `oracle(goal: Prop, confidence: Float = 0.9)`;
- usar `let`, `match`, `if`/`else` e `fail` dentro do corpo para
  composição monádica e busca de prova guiada por padrões.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle não é uma metafunção registrada no compilador"}

Todo `@name(...)` em posição de expressão é verificado contra a autoridade única
`verum_ast::meta_fn::REGISTRY` antes da inferência de tipos. Como
`@llm_oracle` não é uma metafunção registrada no compilador nem uma declaração
`meta` no escopo, chamá-la em código verificado é recusado diretamente com

    error<E0410>: unknown meta-function `@llm_oracle`

em vez de ser tipado como `Unit` ou rebaixado para `nil` (chamadas a uma
declaração `meta` local não expandida são similarmente recusadas com
`error<E0441>`). Dentro de um corpo `tactic`, a verificação de tipos não entra
no corpo (como observado acima), de modo que apenas o aviso `E0410` do parser
se aplica ali. Em `core/math/tactics.vr`, `tactic oracle` carrega
`@verify(formal)` (não uma porta de recurso `@cfg`) como uma tática de modelo.
Leia o bloco acima como a forma pretendida de uma tática oráculo, em vez de
código executável.
:::

Veja **[reference/tactics — Táticas definidas pelo usuário](/pt-br/docs/reference/tactics#user-defined-tactics)**
para a gramática completa, a tabela de tipos de parâmetros e a referência de combinadores.

## Três formatos de corpo de prova {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

A forma compacta. A expressão de tática pode ser uma única tática, uma
sequência (`t1; t2`) ou qualquer combinador.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Um método estruturado `proof by induction`, `proof by cases` ou
`proof by contradiction` é dono das provas de seus ramos. Seguir tal
método com mais táticas é rejeitado: nenhuma tática posterior pode ser descartada.
Coloque a evidência dos ramos dentro do método. Táticas de eliminação nomeadas sem um
bloco de casos, como `induction path; exact(base)`, permanecem sequências de táticas
comuns; o suporte depende do backend de prova selecionado.

A sintaxe de prova é verificada sem descartar a evidência fornecida. A indução forte e
a indução bem-fundada mantêm suas identidades de método distintas; a indução
bem-fundada exige sua relação `ordered_by`. O backend legado de táticas recusa
ambos os métodos sem eliminador verificado e evidência de boa-fundação;
ele não substitui por indução comum. Nomes de métodos desconhecidos são rejeitados.
Corpos aninhados de método ou termo usados como passos individuais de prova estruturada,
modificadores `using` e blocos de configuração de tática não suportados também são rejeitados.
Use parâmetros de teorema tipados comuns para hipóteses nomeadas e enuncie a
conclusão de um corolário explicitamente; `verum_fast_parser` rejeita cláusulas
`given` e `from` legadas (que permanecem apenas em produções mais antigas de
`grammar/verum.ebnf`) e aceita `proof by cases on <expr> { case ... }`.

Anotações de tipo em vinculações `let` de provas estruturadas são retidas na árvore
sintática. A retenção é separada da verificação: o backend legado de táticas
recusa definições locais, extração de testemunha existencial e operações de
vinculação por padrão porque não verifica seu escopo, tipagem e boa-definição.
Ele não deve transformar um valor computado em uma proposição assumida nem introduzir uma
equação sobre um nome livre existente.
Os [perfis de prova na fonte](../tooling/proof-repl.md) especificam as formas que
produzem certificados verificados.

### `proof = term` {#proof-term}

Um termo de prova — uma expressão explícita do tipo da proposição. Usado
quando você já tem uma testemunha construtiva.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Termos de prova interoperam com tipos dependentes — o corpo é uma expressão
comum no nível de tipos.

### Provas estruturadas — `proof { ... }` {#structured-proofs-proof}

Provas passo a passo, legíveis por humanos, que nomeiam fatos intermediários.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` verifica uma proposição intermediária antes de adicioná-la
  ao contexto. Uma justificativa omitida não concede uma hipótese de indução.
- `show prop by ...` verifica uma proposição enunciada; a prova envolvente também deve
  fechar sua própria conclusão.
- Uma tática isolada é verificada em relação ao objetivo ativo real. Falha é um erro,
  mesmo quando outra tática poderia provar o teorema.
- `obtain` é analisado sintaticamente, e o backend legado o recusa porque a introdução de
  testemunha com escopo não é verificada.

### Cobertura de casos e obrigações de indução {#case-coverage-and-induction-obligations}

Casos com guarda primeiro provam que suas guardas cobrem o contexto original e, em seguida,
verificam a conclusão original sob cada guarda. Guardas de padrão e `where`
são conjungidas. Guardas sobrepostas são permitidas; cobertura ausente não é.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Para o backend legado de táticas, a indução inteira usa três obrigações:
zero, um passo de sucessor não negativo e um passo de predecessor não positivo.
Para um teorema `H(n) → P(n)`, a hipótese do passo é `H(n) → P(n)`;
a pré-condição é verificada no alvo real do passo. Isso cobre todo
o domínio matemático dos inteiros, incluindo valores negativos. Não estabelece
correspondência com aritmética de máquina de largura fixa.

As obrigações de indução geradas aceitam ramos coringa em ordem. Padrões de
construtores nomeados exigem evidência tipada de correspondência e são recusados
por este backend. Veja [a referência de táticas](/pt-br/docs/reference/tactics#induction-target)
para um exemplo completo. O backend legado relata descarga por tática/SMT,
não um certificado reproduzido pelo núcleo nativo. Os perfis de prova na fonte mantêm
seus fragmentos suportados separados e seus requisitos independentes de reprodução.

## Provas calculacionais — `calc` {#calculational-proofs-calc}

Cadeia de relações, cada uma justificada, útil para manipulação algébrica:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

A relação pode ser qualquer uma entre `==`, `!=`, `<`, `<=`, `>`, `>=`. A justificativa
de cada passo alimenta a tática ou o lema nomeado.

## Combinadores de táticas {#tactic-combinators}

A gramática de táticas suporta cinco combinadores que permitem construir estratégias
maiores:

| Combinador                           | Significado                                                     |
|--------------------------------------|-----------------------------------------------------------------|
| `t1 ; t2`                            | Aplica `t1` e depois `t2` no(s) objetivo(s) restante(s).        |
| `try { t } else { t2 }`              | Executa `t`; em caso de falha, recorre a `t2`.                  |
| `try { t }`                          | Executa `t`; em caso de falha, não faz nada.                    |
| `repeat { t }`                       | Aplica `t` até falhar, ou `repeat(n) { t }` para forma limitada. |
| `first { t1 ; t2 ; t3 }`             | Aplica o primeiro `t*` que obtiver sucesso.                     |
| `all_goals { t }`                    | Aplica `t` a todo objetivo em aberto.                           |
| `focus(i) { t }`                     | Aplica `t` apenas ao *i*-ésimo objetivo em aberto.              |

Exemplo:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Catálogo de táticas integradas {#built-in-tactic-catalogue}

Um resumo conciso — veja [reference/tactics](/pt-br/docs/reference/tactics)
para assinaturas e contraexemplos.

| Grupo          | Táticas                                                                 |
|----------------|-------------------------------------------------------------------------|
| Trivial        | `trivial`, `assumption`, `contradiction`                                |
| Introdução     | `intro`, `intros`, `exact`, `apply`                                     |
| Simplificação  | `simp`, `unfold`, `rewrite`                                             |
| Aritmética     | `omega` (Presburger), `ring` (anéis comutativos), `field`               |
| Estrutural     | `induction`, `cases`, `blast`                                           |
| Automação      | `auto`, `smt`                                                           |
| Cúbica         | `cubical`                                                               |
| Categoria      | `category_simp`, `category_law`, `descent_check`                        |

`auto` é a ferramenta principal — ela compõe `simp`, `assumption` e uma
busca limitada sobre hipóteses e lemas no escopo.

`smt` despacha para o motor SMT com qualquer backend que vença
o **roteador de capacidades** — veja
[verification/smt-routing](/pt-br/docs/verification/smt-routing).

## Interação com `@verify` {#interaction-with-verify}

Uma função com `@verify(formal)` e uma cláusula `ensures` é
equivalente a gerar um teorema anônimo na fronteira da
função:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

é, para o verificador, o mesmo que:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Quando `@verify(formal)` falha, você pode descer para a forma explícita `theorem`,
escrever uma prova estruturada e diagnosticar por que `auto` não conseguiu
fechar o objetivo.

### Posicionamento de `@verify` em teoremas {#verify-placement-on-theorems}

Além do posicionamento como atributo de declaração antes de `theorem`, um
atributo também pode ficar **entre a lista de parâmetros e as cláusulas de
contrato** — esta é a grafia usada pela biblioteca padrão HoTT / ∞-topos:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Este exemplo vem de dentro do módulo de convolução de Day. Seu contrato
verifica que trocar os pré-feixes preserva o manipulador armazenado da categoria-base.

O parser anexa atributos `@attr(args)` no meio da declaração à lista de
atributos da declaração junto com os atributos iniciais, de modo que a admissão de
verificação respeita o regime solicitado de forma idêntica em ambos os posicionamentos
(`formal | certified | runtime`).

## Quantificadores {#quantifiers}

Expressões com quantificadores podem aparecer em qualquer lugar onde uma expressão é esperada —
em especificações, refinamentos e argumentos de táticas.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Estas são instruções descarregadas por solucionador. Uma premissa existencial fornece apenas
suas restrições enunciadas: a existência de uma testemunha não negativa não implica
a existência de uma testemunha abaixo de um limite superior arbitrário. Quantificadores tipados ou
com guarda também não podem ser apagados quando um backend instancia um lema.

Veja [Quantificadores](/pt-br/docs/language/quantifiers) para a gramática completa.

## Limites de confiança e certificados {#trust-boundaries-and-certificates}

Uma anotação de verificação solicita um modo; ela não é evidência de que uma prova
foi verificada. Descarga por solucionador, verificação nativa de provas, tradução estrangeira
e correspondência com código executável possuem limites de confiança diferentes.

Os [perfis nativos na fonte](/pt-br/docs/tooling/native-proof-replay) verificam julgamentos
de código-fonte suportados usando ambos os algoritmos verificadores nativos. O perfil lógico
preserva tipos dependentes e provas de identidade; o perfil de funções finitas
conecta corpos de funções suportados, chamadas auxiliares e contratos. Cada perfil
possui limites explícitos de admissão. Sintaxe não suportada e recursos esgotados não
contam como afirmações provadas. A reprodução independente em Lean fornece uma verificação
separada de certificados suportados, não uma prova de todo o compilador Rust.

O exportador do projeto recusa alvos de prova estrangeiros porque não
preserva instruções completas de código-fonte tipadas. Não há suporte para um
atalho de certificado `verum check --export-proofs`. Os componentes mantidos do
renderizador preservam argumentos explícitos suportados e recusam corpos de prova cujas
proposições, vinculações ou instanciações genéricas não consigam traduzir. Um
fallback ou esqueleto inacabado não é um certificado. Veja
[Exportação de Provas](/pt-br/docs/verification/proof-export) para os significados dos artefatos e as
condições exigidas para alvos de prova estrangeiros.

## Veja também {#see-also}

- **[reference/tactics](/pt-br/docs/reference/tactics)** — catálogo de táticas.
- **[verification/gradual-verification](/pt-br/docs/verification/gradual-verification)** — a escada completa.
- **[verification/smt-routing](/pt-br/docs/verification/smt-routing)** — como os adaptadores de solucionadores são escolhidos.
- **[verification/proofs](/pt-br/docs/verification/proofs)** — um tutorial prático.
- **[verification/cubical-hott](/pt-br/docs/verification/cubical-hott)** — táticas cúbicas
  e tipos de caminho.
- **[language/quantifiers](/pt-br/docs/language/quantifiers)** — `forall`, `exists`.
