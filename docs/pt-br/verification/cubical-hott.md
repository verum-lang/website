---
sidebar_position: 6
title: Cubical e HoTT
description: "Documentação do Verum: Cubical e HoTT."
locale: "pt-br"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/pt-br/docs/verification/cubical-hott"
---

# Teoria de tipos cubical e HoTT {#cubical-type-theory-and-hott}

O sistema de tipos do Verum inclui um fragmento **cubical** — tipos de caminho,
tipos indutivos superiores e univalência computacional. Isso permite
raciocínio equacional que SMT simples não consegue expressar.

:::caution{title="Executando as operações de caminho"}

O interpretador de bytecode avalia um caminho reflexivo em qualquer extremidade do intervalo.
Para um ponto inteiro, esta função retorna `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Se o ponto for ele próprio uma função, chamar o resultado da aplicação de caminho
no interpretador gera `callable ownership requires a declared function carrier`.
Sob o rebaixamento AOT nativo (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` rebaixa diretamente para IR nativo
(`lower_value_identity`), enquanto `CubicalSubOpcode::PathApp` falha explicitamente
durante o rebaixamento LLVM com `LlvmLoweringError::unsupported` em vez de
emitir símbolos de linkedição sem resolução.

O verificador de código-fonte examina os operandos das expressões `@builtin_*`,
incluindo corpos de clausuras. Ele rastreia empréstimos que um resultado pode carregar para fora
do chamador. Por exemplo, retornar `@builtin_refl(&x)` como referência a
uma variável local `x` é rejeitado.

O verificador de código-fonte ainda pode aceitar uma entrada do tipo `HottPath<Int>(2, 5)`
como resultado do tipo `HottPath<Int>(5, 2)`. Uma prova de simetria exige
reverter o caminho.
:::

A função `core.math.hott.happly<A: Copy, B>(f, g, p, x)` recebe um caminho
entre duas funções e o aplica em um ponto `x` do tipo `A`. Avaliar
o caminho pode usar esse ponto repetidamente. A restrição `Copy` impede que uma
referência exclusiva seja duplicada por meio dos resultados.

Os argumentos de `core.math.cubical.Square<A>` começam com os quatro cantos
`a00, a01, a10, a11`. A aresta superior vai de `a00` a `a01`, a inferior
de `a10` a `a11`, a esquerda de `a00` a `a10` e a direita de
`a01` a `a11`. O verificador de código-fonte aceita uma aresta revertida nessa fronteira.

## Início rápido {#quick-start}

Construa um caminho de reflexividade (`refl(x)`) que testemunha `HottPath<T>(x, x)` de
`core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Por que cubical {#why-cubical}

A igualdade tradicional é:
- **Proposicional**: `a == b` é uma proposição; provas vivem em um
  universo separado.
- **Definicional**: `a ≡ b` se reduzem à mesma forma normal;
  grosseira demais.

A **igualdade por caminhos** é melhor: `HottPath<A>(a, b)` é um _caminho
contínuo_ de `a` até `b` no tipo `A`. Caminhos compõem-se, invertem-se e
transportam valores — e são computacionais, o que significa que
`transport refl x` realmente reduz para `x`.

## Tipos de caminho {#path-types}

O arquivo `core/math/hott.vr` da biblioteca padrão declara o tipo e suas
formas de introdução / eliminação. Estas são as assinaturas
canônicas — o compilador vincula cada `@builtin_*` a uma
suboperação VBC `CubicalExtended` por meio dos ramos
`@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` em
`verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Caminho no tipo A de a até b. Conceitualmente uma função do
// intervalo [0, 1] para A tal que p(i0) = a e p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Reflexividade
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inversa (simetria)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concatenação (transitividade)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Uma declaração `@builtin_path` vincula um tipo portador e duas extremidades.
Ambos os tipos das extremidades devem resolver para esse portador no módulo declarante.
Um apelido de tipo transparente pode nomear o portador.

Ambas as formas alcançam seus ramos de geração de código e emitem a
suboperação `CubicalExtended` correspondente. O verificador de tipos aceita o espaço de nomes `builtin_`;
o rebaixamento deve preservar a operação selecionada.

## O intervalo `I` {#the-interval-i}

`core.math.hott` fornece as duas extremidades fechadas `i0` e `i1`. A reversão
as troca. O encontro (`meet`) seleciona a extremidade inferior e a junção (`join`) seleciona a extremidade
superior. Cada uma dessas operações recebe coordenadas do tipo `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` compara duas extremidades e retorna `Bool`.

## Transporte {#transport}

O transporte move um valor ao longo de um caminho em nível de tipos:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Propriedade fundamental: `transport(refl(A), x) ≡ x` reduz definicionalmente.
O transporte ao longo de um caminho não-refl realiza a computação codificada no
caminho — para caminhos de univalência, esta é a função de equivalência.

## Tipos indutivos superiores {#higher-inductive-types}

HITs permitem construtores de caminho:

```verum
// Círculo: um ponto e um laço não trivial.
type Circle is
    | Base
    | Loop() = Base..Base;

// Intervalo: duas extremidades e um caminho entre elas.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Truncamento proposicional: quaisquer dois elementos são iguais por caminho.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

A correspondência de padrões em um HIT deve tratar tanto construtores de valor quanto
de caminho; o compilador verifica a coerência.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Univalência computacional {#computational-univalence}

O axioma da univalência diz: _equivalência de tipos implica igualdade de tipos_.
O normalizador cubical do Verum implementa isso computacionalmente.
`ua` é declarado como um axioma do Verum em `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Como `ua` é declarado em `core/math/hott.vr` sem um atributo
`@framework(...)`, ele não é relatado por `verum audit --framework-axioms` (que
enumera declarações anotadas com `@framework`). Com uma equivalência
concreta, o transporte ao longo de `ua(e)` reduz pelas regras do normalizador
cubical (implementadas em `verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

O núcleo nomeado implementa `Transport` ordinário sobre reflexividade e
redução de `PathOver` reflexivo em
`crates/verum_kernel/src/support.rs::normalize_core`. Essas regras não
estabelecem todas as obrigações de fibrância de Kan.

`CoreTerm::HComp` e `CoreTerm::Glue` nomeados brutos são recusados com um erro
`UnsupportedCubical`. Sua sintaxe é retida para diagnósticos, mas
nem a tipagem nem a normalização interpretam nomes de variáveis como evidência de face ou
atribuem regras gerais a termos arbitrários `CoreTerm::HComp` ou `CoreTerm::Glue`.
Um esquema de regra abstrato exportado ou uma entrada de catálogo não estabelece
aceitação pelo núcleo nomeado.

A álgebra de faces em `crates/verum_kernel/src/cofibration.rs` fornece junções,
encontros, implicação e restrição de extremidades finitas e canônicas. Suas formas
normais imutáveis removem contradições, cláusulas duplicadas e cláusulas absorvidas.
O analisador sintático de verificação rebaixa para essa álgebra compartilhada apenas após verificar
todas as dimensões mencionadas contra um escopo explícito, incluindo dimensões
cujas ocorrências desaparecem durante a simplificação. Isso verifica a fórmula de face;
não descarrega as obrigações restantes do termo cubical.
Em particular, `(i = 0) ∨ (i = 1)` não é o intervalo inteiro.

`crates/verum_kernel/src/interval.rs` fornece uma álgebra de intervalos de De Morgan
separada: extremidades, dimensões, encontro, junção, involução e substituição.
Suas expressões canônicas preservam `i ∧ ~i ≠ 0` e `i ∨ ~i ≠ 1`; tratar
intervalos como valores booleanos invalidaria o raciocínio cubical. A projeção de
extremidades mapeia uma expressão de intervalo para a álgebra de faces compartilhada.
`Context::extend_dimension` e `Context::check_interval` verificam um espaço de nomes
de dimensões separado em `crates/verum_kernel/src/ctx.rs`. `Context::assume_face`
adiciona suposições de face com escopo; `entails_face` verifica cobertura e
`intervals_equal` verifica igualdade de intervalos sob cada disjunto da
suposição. Dimensões livres mantêm sua estrutura de De Morgan completa: concordância
em suas extremidades por si só é insuficiente. Erros de escopo são rejeitados mesmo sob
suposições contraditórias. A substituição geral de intervalos em faces comuta com a
projeção de extremidades.

Separadamente de `CoreTerm::Glue` bruto, `crates/verum_kernel/src/total_glue.rs`
fornece **regras derivadas de Glue estrito** sobre o fragmento limitado `Pi`/`Sigma`/`Path`
(no máximo 256 nós de AST e profundidade de aninhamento 16 por entrada, registro de
axiomas vazio e níveis de universo fechados correspondentes):

- **Face total (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce` verifica um
  isomorfismo estrito (`f : T → A`, `g : A → T`, seção definicional,
  retração e coerência triangular) em uma face implicada em um `Context`
  não contraditório, retornando uma testemunha de grafo `Sigma` verificada cujas
  `TotalGlue::unglue` e `GlueIndex::unglue_function` reproduzem-se por meio de julgamentos
  ordinários de `Pi`/`Sigma`/`Path`. `GlueIndex::unglue_from_equivalence` valida cada campo de uma
  `GlueEquivalence` especializada (`forward`, `backward`, `fwd`, `bwd` e o
  `proof` `GlueHalfAdjoint` aninhado) contra caminhos definicionais estritos antes
  de derivar `T → A`.
- **Cobertura parcial finita (`GlueCover` / `PartialGlue`):** `GlueCover::introduce`
  verifica um portador global e uma base com um sistema finito de paredes cobrindo uma
  face com escopo (no máximo 8 cláusulas no total e 16 literais por cláusula), verifica
  cobertura exata de paredes e concordância de sobreposição aos pares sobre fibras, ambos os mapas e
  pontos em toda interseção não vazia de paredes, e suporta projeção
  global (`project`), restrição a uma única parede (`restrict`), reindexação de
  intervalo (`reindex`), abstração de parâmetros (`unglue_function`) e instanciação de
  termos (`instantiate`) com caminhos `GlueAgreement` reproduzíveis.

Expressões de intervalo não são termos ordinários em um universo fibrante. Essas
regras derivadas de Glue estrito cobrem apenas isomorfismos estritos no fragmento
limitado `Pi`/`Sigma`/`Path`; elas não fornecem vinculadores gerais de caminhos cubicais,
composição de Kan `HComp` geral, equivalências dependentes arbitrárias ou regras de tipagem
e redução para `CoreTerm::Glue` bruto ou valores de runtime VBC.

O termo nomeado `Transport(p, x)` exige `p : Path(Type(u), A, B)`
e `x : A`, e retorna um termo de `B`. Ele reduz para `x` apenas quando `p`
normaliza para `Refl(A)`. Caminhos neutros permanecem explícitos. Nomes locais como
`i1`, `true` ou `1` não carregam autoridade computacional. O termo nomeado
serializado usa a marcação `Transport` com campos `path` e `value`; payloads legados
`Transp` com argumento de regularidade são rejeitados.

Essa operação não implementa o `transp` cubical generalizado. Essa operação
exige um intervalo tipado e um julgamento de constância na face especificada,
conforme descrito nas [regras de transporte do Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
O núcleo nomeado não fornece esse julgamento. Sua regra de reflexividade
pertence à eliminação de identidade ordinária e não deve ser apresentada como
a igualdade definicional do Cubical Agda.

Para `PathOver(M, p, x, y)`, o núcleo nomeado exige evidência
`p : Path(B, a, b)`, uma família `M : B → U` e extremidades
`x : M(a)` e `y : M(b)`. Uma anotação de tipo de caminho não pode substituir a
evidência de caminho. `PathOver(M, Refl(a), x, y)` reduz para o caminho
homogêneo `Path(M(a), x, y)`. Extremidades coincidentes de um laço que de outro modo é neutro
não autorizam essa redução. Este é o caso reflexivo de caminhos dependentes
descrito em [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
A eliminação indutiva superior permanece recusada até que sua evidência de coerência
de caminho seja verificada; veja [limitações atuais](/pt-br/docs/architecture/verification-pipeline#current-limitations).

## Inventário em Cubical Agda {#cubical-agda-inventory}

O arquivo exportado `verification/external/agda/KernelSoundness.agda` descreve
sintaxe e lista nomes de regras suportadas e omissões. O modo cubical do Agda
pode verificar essas declarações. O artefato não contém derivação de
transporte, composição ou colagem para o verificador do Verum. O verificador nativo
recusa `HComp` e `Glue` onde evidência de fronteira seria necessária.
A reprodução via CLI executa Lean, Coq e Isabelle. [Verificação por provadores externos](/pt-br/docs/architecture/external-prover-verification)

Aplicações:
- **Tipos quociente**: expresse `Q = A / R` como um HIT, prove a propriedade
  universal e use-o computacionalmente.
- **Codificações de efeitos**: mônadas livres e manipuladores de efeitos como
  equivalências entre fragmentos de programa.
- **Formalização matemática**: grupos, anéis, categorias onde
  «equivalente» e «igual» não devem divergir.

## Apagamento de provas {#proof-erasure}

O maquinário cubical é **apagado** durante a geração de código VBC
(`verum_compiler::phases::proof_erasure`). Caminhos, transportes e casos de caminho HIT
compilam para operações de identidade / passagem direta. Seu código executa em
velocidade máxima; os tipos são uma ferramenta de tempo de compilação.

## `Equiv<A, B>` {#equiv}

Uma equivalência é uma função `A → B` pareada com uma inversa
bilateral mais o pacote completo de coerência HoTT. O arquivo `core/math/hott.vr`
da biblioteca padrão declara o tipo como:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

O registro armazena quatro valores de função pura separados. Dentro de `core.math.hott`,
`(e.forward)(a)` aplica a função armazenada em `e.forward` a `a`.
Um módulo importador não pode ler esses campos privados. O campo `proof`
carrega a testemunha de quase-inversa `IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* Coerência HoTT — as duas maneiras de mostrar
                   f(g(f(a))) = f(a) concordam */
};
```

A construção dentro de `core.math.hott` fornece todas as quatro funções e
o registro de prova. Os tipos dos campos permitem que as quatro funções sejam
fornecidas de forma independente.

## Táticas para cubical {#tactics-for-cubical}

A gramática expõe três táticas específicas de cubical em sua
produção `tactic_name`: `cubical`, `category_simp` e
`category_law`, além do verificador de descida `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` despacha para o normalizador cubical
(`verum_smt::cubical_tactic`), que normaliza igualdades `lhs == rhs`
sobre `CubicalNorm` — cobrindo redução de caminhos (as oito regras acima) e
normalização de transporte ao longo de `refl` / `ua(e)` / `sym(ua(e))`. Verificação
geral de coerência para casos de caminho HIT e reduções de `Glue` / `Unglue` não
estão implementadas em `verum_smt::cubical_tactic` (regras estritas derivadas de Glue
residem separadamente em `verum_kernel::total_glue`).

Veja `verum_smt/src/cubical_tactic.rs` para o roteamento.

## Limitações {#limitations}

- **Igualdade decidível** no fragmento cubical não é universal;
  alguns objetivos de caminho exigem termos de prova, não `by auto`.
- **Correspondência de padrões em HIT** exige provas de coerência para ramos sobre
  construtores de caminho — o compilador as emite quando a obrigação é
  sintática; caso contrário, solicita ao usuário.
- **Desempenho**: a redução cubical pode ser custosa em tempo de compilação
  para código fortemente tipado com quocientes. O cache mitiga.
- **A superfície da biblioteca padrão distribuída relata `Unit`.** As declarações acima
  funcionam quando você mesmo as escreve — uma declaração local `type MyPath<A>(a, b)
  is @builtin_path;` com seu construtor `@builtin_refl` compila e
  executa. Chamar as ARQUIVADAS não funciona: `mount core.math.hott.{refl};
  let x: Int = refl(7);` responde `expected 'Int', found 'Unit'`, pois o
  arquivo não manteve o tipo de retorno declarado de `refl`. Tudo o mais nesta
  página — o axioma, o normalizador, as suboperações — está presente e
  verificado.

## Quando usar {#when-to-use}

- Formalização de estruturas algébricas (grupos, monoides, anéis).
- Tipos quociente que realmente precisam computar.
- Equivalências de efeitos / programas que você deseja usar como reescritas.
- Pesquisa — aplicações de HoTT em seu domínio.

Para a maioria do código Verum — CRUD, protocolos, lógica de sistemas — tipos de refinamento e
dependentes são suficientes. O cubical está disponível quando você precisar dele.

## Veja também {#see-also}

- **[Tipos dependentes](/pt-br/docs/language/dependent-types)** — Σ, Π, caminhos
  no nível da superfície; como eles se entrelaçam com o restante da
  linguagem.
- **[Provas](/pt-br/docs/verification/proofs)** — DSL de táticas e o
  papel do núcleo na reverificação de cada termo de prova cubical.
- **[Axiomas de framework](/pt-br/docs/verification/framework-axioms)** —
  postulando resultados externos adjacentes a HoTT (∞-topoi HTT de Lurie,
  coerência de Baez–Dolan, super-coesão DCCT de Schreiber) cuja
  mecanização está fora de escopo.
- **[Arquitetura → Integração SMT](/pt-br/docs/architecture/smt-integration)**
  — despacho de táticas cubicais.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
  — regras de caminho suportadas e as fronteiras da aceitação nativa de provas.
