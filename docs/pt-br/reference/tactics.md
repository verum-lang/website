---
sidebar_position: 10
title: Catálogo de Táticas
description: "Todas as táticas embutidas — assinaturas, semântica e quando recorrer a cada uma."
locale: "pt-br"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/pt-br/docs/reference/tactics"
---

# Catálogo de Táticas {#tactic-catalogue}

Táticas são os verbos da DSL de provas de Verum. Uma tática transforma um estado
de prova — zero ou mais objetivos abertos, cada um com um contexto de hipóteses —
em um novo estado de prova. Um `proof by T` é bem-sucedido quando `T` reduz o
estado de prova a zero objetivos.

Esta página é a referência de todas as táticas **embutidas**. Para a sintaxe
da DSL, veja [DSL de Provas](/pt-br/docs/language/proof-dsl).

Gramática:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Início rápido {#quick-start}

Descarregue identidades aritméticas automaticamente usando `proof by auto` em
declarações `theorem` ao lado de uma `fn main()` executável:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Táticas triviais {#trivial-tactics}

### `trivial` {#trivial}

Resolve objetivos que são verdadeiros por definição: `true`, `0 <= 0`,
`forall x: Unit. x == ()` e igualdades reflexivas simples.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Fecha um objetivo se ele for **exatamente** uma das hipóteses atuais.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Fecha qualquer objetivo se as hipóteses incluírem uma contradição lógica
(ex.: `h: False`, ou `a > b` junto com `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Táticas de introdução {#introduction-tactics}

### `intro` {#intro}

Introduz uma variável ou hipótese a partir do objetivo:

- `forall x: T. P(x)` → `P(x)` com `x: T` no contexto.
- `P -> Q` → o objetivo torna-se `Q` com `h: P` no contexto.

```text
// Objetivo: forall n: Int. n == n
proof {
    intro n;
    // Agora: n: Int, objetivo: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Repete `intro` até que o objetivo não seja mais um `forall` nem uma
implicação. Um movimento inicial comum.

### `exact(term)` {#exact-term}

Fornece o termo de prova exato — usado quando o chamador possui uma testemunha.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Aplica um lema ou hipótese. Casa o objetivo com a conclusão do
lema; as premissas restantes tornam-se novos subobjetivos. O backend de táticas
substitui os mesmos argumentos inferidos na conclusão e em cada premissa.
Apenas parâmetros de lema declarados podem ser inferidos; nomes de funções e predicados
permanecem fixos. Argumentos explícitos mantêm sua estrutura de expressão e devem
corresponder à aridade declarada. Eles não podem ser substituídos por valores inferidos diferentes
para fazer um objetivo encaixar. Ligadores existenciais não são parâmetros de lema
instanciáveis universalmente.

```text
// Objetivo: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Táticas de simplificação {#simplification-tactics}

### `simp` {#simp}

Simplificador baseado em reescrita. Aplica o conjunto integrado de lemas de
simplificação e igualdades em escopo até atingir um ponto fixo.

```text
proof by simp
```

`simp` é a primeira opção a tentar para identidades algébricas, contêineres
triviais e lemas da biblioteca padrão.

Verum não possui sintaxe de chamada com argumentos nomeados; para fornecer
lemas extras à simplificação, use `simp_with([lemma1, lemma2])`. O backend de
táticas recusa `simp at hypothesis` até que possa verificar a transformação
daquela hipótese específica; ele não substitui a operação solicitada por
desdobramento ou simplificação do objetivo.

### `unfold(name)` {#unfold-name}

Expande uma definição em um passo. Útil quando `simp` recusa devido à
opacidade:

```text
proof {
    unfold is_sorted;          // expande o predicado
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Reescreve o objetivo da esquerda para a direita pela igualdade fornecida
(`rewrite` ou seu apelido curto `rw`). Para reescrita da direita para a
esquerda (reversa), coloque `<` antes do termo de igualdade (`rewrite < eq`).
Uma cláusula opcional `at hyp` direciona para uma hipótese quando suportado
pelo backend de provas:

```text
proof {
    rewrite add_comm(a, b);    // substitui `a + b` por `b + a`
    rewrite < add_zero(a);     // direção reversa
    simp
}
```

## Táticas aritméticas {#arithmetic-tactics}

### `omega` {#omega}

Procedimento de decisão para **aritmética de Presburger** — aritmética linear
inteira com +, −, multiplicação por constante, <, ≤, =, ≠ e quantificadores.

Resolve:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**Não** resolve objetivos não lineares (`a * b == b * a` pode falhar,
`a * a >= 0` falha). Use `ring` para esses casos.

### `ring` {#ring}

Decide igualdades em anéis comutativos — identidades polinomiais em
`Int`, `Float`, `Rational` e anéis definidos pelo usuário.

```verum
proof by ring          // para (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Como `ring`, mas sobre corpos — permite divisão por diferente de zero. Requer
hipóteses de que os denominadores sejam diferentes de zero.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Táticas estruturais {#structural-tactics}

### `induction(target)` {#induction-target}

O backend legado de táticas suporta indução sobre inteiros com sinal. Ele cria
obrigações em zero, em `k + 1` para `k` não negativo e em `k - 1` para
`k` não positivo. As pré-condições do teorema são substituídas em cada alvo;
elas não são concedidas em um predecessor não relacionado.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Cada obrigação gerada precisa de um ramo. Provas escritas nos ramos são verificadas
seja o objetivo original automaticamente decidível ou não. Um `have` deve
ser provado a partir do contexto real gerado; ele não pode inventar uma hipótese
de indução. Padrões de construtor nomeados, indução estrutural geral, indução
forte e indução bem-fundada exigem eliminadores tipados verificados que
este backend ainda não fornece e são explicitamente recusados.

### `cases(target)` {#cases-target}

Uma tática nomeada pode dividir um parâmetro booleano ou uma hipótese disjuntiva.
Casos estruturados usam padrões literais sem ligação ou predicados explícitos.
Eles devem provar a cobertura das guardas e estabelecer a conclusão original em
cada ramo. Padrões com ligadores e construtores exigem evidência de correspondência
tipada separada.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Busca estrutural pesada — tenta `intro`s, `cases`, `simp`,
`assumption` e um conjunto limitado de aplicações de lemas. Melhor quando
`auto` não é forte o suficiente, mas o objetivo ainda é proposicional ou
simplesmente quantificado.

## Automação {#automation}

### `auto` {#auto}

O cavalo de batalha. Compõe `intros`, `simp`, `assumption`, `omega` e uma
busca limitada sobre lemas no escopo. É o padrão quando nenhuma tática é
especificada por uma função `@verify(formal)`.

`auto` não recebe **nenhum parâmetro** — `tactic auto() { auto }`. Não há
configuração `depth`, `lemmas` ou `timeout` para passar, nem há forma de chamada
com argumentos nomeados na linguagem: `arg_list` em `grammar/verum.ebnf` é
uma lista de expressões, portanto `auto(depth = 8)` é analisado como uma
atribuição e falha com `unbound variable: depth`.

A forma da biblioteca de variar uma tática é uma **tática separada**, não uma
bolsa de opções — `simp()` ao lado de `simp_with(lemmas)`, `intro()` ao lado de
`intro_as(name)`, `destruct(var)` ao lado de `destruct_as(...)`. Para trazer
lemas extras para uma busca, nomeie-os:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Entrega o objetivo à camada SMT — um único adaptador ou um portfólio,
selecionado pelo roteador. Veja
[verification/smt-routing](/pt-br/docs/verification/smt-routing).

```text
proof by smt
```

`smt` também não recebe parâmetros — `tactic smt() { smt }`. Backend,
lógica e tempo limite são decisão do roteador, não um argumento de chamada; veja
[verification/smt-routing](/pt-br/docs/verification/smt-routing) para saber o que
o orienta.

## Teoria de tipos cúbica {#cubical-type-theory}

### `cubical` {#cubical}

Resolve igualdades por raciocínio cúbico: `transport`, `hcomp` e
leis de coerência na teoria de tipos cúbica. Necessária para provas envolvendo
caminhos `HottPath<T>(a, b)`.

Veja [verification/cubical-hott](/pt-br/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Teoria das categorias {#category-theory}

### `category_simp` {#categorysimp}

Simplifica diagramas comutativos e identidades categoriais. Conhece
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, leis de funtores, leis de mônadas e
leis de adjunção.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Declarada em `core.math.tactics` como `tactic category_law<C: Category>()`
(sem parâmetro de valor). Despacha automaticamente sobre o objetivo categorial —
aplicando leis de identidade, associatividade e de funtor/mônada sem receber um
argumento com o nome da lei.

### `descent_check` {#descentcheck}

Verifica que uma construção sobre uma categoria de coberturas é coerente — usada
em contextos de verificação em teoria de feixes e teoria de esquemas.

## Combinadores {#combinators}

### `;`  (sequenciamento) {#sequencing}

Executa táticas em ordem. Expressão idiomática comum:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Se `t` falhar (deixar os objetivos inalterados ou gerar erro), executa `t2` em vez disso.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Forma abreviada de `try { t } else { trivial }` — nunca falha, mesmo se `t`
não fizer nada.

### `repeat { t }` e `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` aplica `t` até parar de fazer progresso
(`TacticExpr::Repeat(Heap<TacticExpr>)`). A forma limitada `repeat(n) { t }`
é reservada em `grammar/verum.ebnf` e ainda não é aceita pelo
`verum_fast_parser` nem pelo avaliador de táticas.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Tenta cada `t_i` em ordem; a primeira que obtiver sucesso vence. Se todas
falharem, `first` falha.

```text
proof by first {
    omega ;         // barato, frequentemente funciona
    ring ;
    smt             // último recurso pesado
}
```

### `all_goals { t }` {#allgoals-t}

Aplica `t` a cada subobjetivo gerado pela tática anterior:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

A forma não indexada implementada aplica `t` ao objetivo ativo. A seleção
indexada em uma pilha explícita de objetivos não é suportada por esta superfície
de táticas; não dependa de `focus(i)` para selecionar um ramo. Use corpos de caso
verificados explícitos quando os ramos precisarem de evidências diferentes.

## Táticas definidas pelo usuário {#user-defined-tactics}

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

Apenas erros sintáticos são capturados — o analisador sintático entra no corpo. Portanto, um
`verum check` limpo sobre um arquivo contendo uma tática não diz nada sobre
o que o corpo da tática referencia ou se seus tipos se alinham. Leia os
corpos nesta página como ilustrações da forma e não espere ajuda do compilador
ao escrever os seus.

:::

`tactic name<generics>(params) { body }` declara uma tática que
compõe táticas embutidas e definidas pelo usuário. As táticas são polimórficas,
tipadas e estruturadas — elas podem receber parâmetros tipados com valores padrão,
variáveis de tipo abertas e construir sua busca de prova com `let`, `match`,
`if` e `fail`, além dos combinadores usuais.

### Forma mínima {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Táticas genéricas {#generic-tactics}

As táticas podem ser parametrizadas por tipos — essencial para escrever uma vez e
aplicar em todos os modelos de uma teoria:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Argumentos de tipo são passados entre colchetes angulares nos locais de chamada:
`category_law<C>()`, `functor_law<F.Source>()`.

### Parâmetros tipados {#typed-parameters}

Os parâmetros aceitam tanto as formas clássicas de *kind* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) quanto qualquer tipo concreto. Um
valor padrão opcional é fornecido com `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle não é uma metafunção registrada"}

`@llm_oracle` não está registrada em `verum_ast::meta_fn::REGISTRY`. Em
posição comum de expressão, chamar uma `@name(...)` desconhecida é recusado
com `error<E0410>: unknown meta-function`. Dentro do corpo de uma `tactic`
(como `core/math/tactics.vr`, que usa `TacticProp`), o corpo é analisado
sintaticamente sem verificação de tipos. Leia o bloco acima como a forma
pretendida de uma tática de oráculo; a tabela de kinds de parâmetro abaixo
não é afetada.
:::

| Kind de parâmetro | Significado                                                 |
|-------------------|-------------------------------------------------------------|
| `Expr`            | Qualquer expressão — ligada como está, substituída no corpo |
| `Type`            | Uma expressão de tipo                                       |
| `Tactic`          | Uma tática de ordem superior (uma tática que recebe táticas)|
| `Hypothesis`      | Um identificador simples referindo-se a uma hipótese no escopo |
| `Int`             | Um literal inteiro                                          |
| `Prop`            | Uma proposição de primeira classe                           |
| *qualquer tipo*   | Parâmetro tipado arbitrário — `Float`, `List<T>`, `Maybe<U>`, …|

### Corpos de táticas estruturados {#structured-tactic-bodies}

Corpos de táticas não são apenas sequências de combinadores — eles podem encadear
estado local e ramificar sobre valores:

- `let name: T = expr;` — ligação local, análoga ao `let x ← …` monádico do Lean.
  O valor ligado fica disponível para o restante da sequência de táticas.
- `match scrutinee { P => tactic, … }` — ramificação direcionada por padrões;
  cada ramo é uma expressão de tática completa.
- `if cond { t1 } else { t2 }` — execução condicional de tática.
- `fail("reason")` — aborta este ramo de prova com um diagnóstico; alimenta
  os combinadores `try`/`first` envolventes para recuperação.

### Gramática {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Guia rápido: quando recorrer a qual {#cheat-sheet-when-to-reach-for-which}

| Tipo de objetivo                            | Primeira tentativa | Alternativa                        |
|---------------------------------------------|--------------------|------------------------------------|
| Igualdade trivial                           | `trivial`          | —                                  |
| `H ⊢ H`                                     | `assumption`       | —                                  |
| Aritmética linear inteira                   | `omega`            | `smt`                              |
| Identidade polinomial                       | `ring`             | `field`, `smt`                     |
| Indução sobre inteiros com sinal            | `induction`        | `auto` em cada obrigação gerada    |
| Divisão de casos pontual                    | `cases`            | `blast`                            |
| Reescrita por um lema conhecido             | `rewrite`          | `simp_with([...])`                 |
| Expandir uma definição nomeada              | `unfold`           | `simp`                             |
| Desconhecido — teoria SMT geral             | `smt`              | `auto`                             |
| Caminho cúbico / HoTT                       | `cubical`          | —                                  |
| Lei de categoria / funtor / mônada          | `category_simp`    | `category_law`                     |
| "Tenho uma testemunha"                      | `exact`            | `apply`                            |
| "Eliminar universais e implicações"         | `intros`           | `auto`                             |
| Não sei — apenas deixar o motor tentar      | `auto`             | `smt`, `blast`                     |

## Veja também {#see-also}

- **[DSL de Provas](/pt-br/docs/language/proof-dsl)** — declarações de
  theorem/lemma/axiom, `calc`, provas estruturadas.
- **[verification/smt-routing](/pt-br/docs/verification/smt-routing)** — como
  `smt` escolhe entre um único adaptador e um portfólio.
- **[verification/cubical-hott](/pt-br/docs/verification/cubical-hott)** —
  a tática `cubical` em profundidade.
- **[cookbook/calc-proofs](/pt-br/docs/cookbook/calc-proofs)** — exemplos de
  cadeias `calc`.
