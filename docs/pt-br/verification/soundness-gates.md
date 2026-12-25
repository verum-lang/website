---
sidebar_position: 30
title: Portões de solidez na validação de provas
description: "Documentação do Verum: Portões de solidez na validação de provas."
locale: "pt-br"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/pt-br/docs/verification/soundness-gates"
---

# Portões de solidez na validação de provas {#soundness-gates-in-proof-validation}

O validador de provas (`verum_verification::proof_validator`) situa-se
entre os termos de prova fornecidos pelo usuário e o núcleo. Seu papel é
transformar todo caminho do tipo «confiar no usuário» em um portão de
verificação explícito que ou aceita uma prova por um motivo real ou a
rejeita com um diagnóstico. Esta página enumera os portões de solidez que
protegem cada regra de prova, o que acontece quando o portão dispara e
como estender o conjunto de portões ao adicionar uma nova regra.

:::note{title="Duas camadas distintas de portões"}
Os portões documentados aqui são os **portões de `proof_validator`** —
o verificador de árvores de prova de alto nível que elabora táticas
escritas pelo usuário + provas estruturadas em termos verificáveis pelo
núcleo.

Existe uma **segunda** camada de portões de solidez dentro do próprio
núcleo confiável (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): as quatro correções de
DEFECT (η-completude, estouro de universo, `whnf` limitado por
combustível, tipo-reivindicado-é-um-tipo), o portão `Neutral::NStuck` de
aplicação de não função e o contrato de acordo unânime imposto pelo
[diferencial de três núcleos](../architecture/three-kernel-differential.md).
Um erro em qualquer uma das camadas é capturado de forma independente —
as duas camadas juntas implementam todo o pipeline de solidez.
:::

A regra arquitetural em todo portão é a mesma: **o validador nunca avança
de estado a partir de um termo de prova a menos que o termo corresponda
estruturalmente ao objetivo que alega descarregar**. Similaridade
sintática não é prova de propriedade matemática; forma compartilhada sob o
operador errado não é igualdade.

## Catálogo de portões {#catalogue-of-gates}

### `apply` — regras de inferência definidas pelo usuário {#apply-user-defined-inference-rules}

Caminho: `validate_apply` → `apply_inference_rule` → ramo abrangente (catch-all).

O ramo abrangente passa por `lookup_registered_rule`, que lê
`self.inference_rules` populado via
`register_inference_rule(name, premises, conclusion)`. **Não há recurso
alternativo** para «confiar no usuário» quando o nome da regra é
desconhecido: o portão retorna
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
com uma dica apontando para `register_inference_rule` como remediação.

A verificação de aridade ocorre no mesmo portão: o usuário deve fornecer
exatamente o número de premissas que o esquema da regra declara; caso
contrário, `"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — regras de quantificadores {#forallelim-existsintro-quantifier-rules}

Caminho: `apply_inference_rule` → ramos `"forall_elim" | "univ_elim"` e
`"exists_intro" | "exist_intro"`.

O portão `forall_elim` exige que `premises[0]` seja sintaticamente
`ExprKind::Forall { .. }`. O portão `exists_intro` exige que a conclusão
esperada seja sintaticamente `ExprKind::Exists { .. }`. Sem esses
portões, ambas as regras aceitavam qualquer premissa + qualquer resultado
esperado, espelhando o vazamento de solidez do ramo abrangente.

A correspondência completa de ordem superior (verificar `expected =
body[x := t]` para algum `t`) é tratada separadamente; os portões de
forma atuais capturam o uso indevido comum de aplicar essas regras a
termos não quantificados.

### `Hypothesis { id, formula }` — referenciando uma hipótese {#hypothesis-id-formula-referencing-a-hypothesis}

Caminho: `validate_hypothesis`.

Três portões são acionados:

1. **Sanidade**: `formula == expected` (a fórmula do usuário corresponde
   à afirmação).
2. **Referência**: `h{id}` está em escopo.
3. **Conteúdo**: a hipótese em `h{id}` realmente carrega `formula` como
   sua proposição. Sem esse portão, uma hipótese `h0 : P` poderia ser
   re-rotulada pelo usuário como provando `Q` sempre que `Q == expected`
   sintaticamente.

A incompatibilidade em (3) retorna
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — substituição via igualdade {#rewrite-hypothesis-substitution-via-equality}

Caminho: `try_rewrite` (proof_search) e `try_rewrite_at`.

A hipótese nomeada é resolvida por meio de `find_hypothesis_index`. A
hipótese resolvida deve ser estruturalmente um `Binary { op: Eq, .. }`;
caso contrário, o portão retorna
`"rewrite: hypothesis '<name>' is not an equality"`. Não há recurso
alternativo de varrer até a primeira igualdade ignorando o nome — a
escolha de hipótese do usuário é respeitada, incluindo o diagnóstico
quando essa escolha está errada.

O percorredor recursivo `try_rewrite_once` cobre a forma completa de
`ExprKind` — Call, MethodCall, Field, TupleIndex, Index, Tuple, Array,
Cast, Pipeline, NullCoalesce, Try — de modo que a correspondência de
subtermos alcança chamadas de função e literais estruturados, não apenas
árvores aritméticas / Booleanas.

### `Exact { term }` — descarregamento por exibição {#exact-term-discharging-by-exhibition}

Caminho: `apply_exact` (tactic_evaluation).

Descarrega o objetivo apenas quando o termo satisfaz uma das condições:

1. Um `Path` cujo nome resolve para uma hipótese cuja proposição é
   estruturalmente igual ao objetivo — a forma canônica `exact h`.
2. A própria expressão do objetivo, por igualdade estrutural (cobre o
   literal `true ⊢ true`, igualdades reflexivas e a redeclaração literal
   do objetivo).

Qualquer outra coisa retorna `TacticError::Failed` nomeando a forma do
termo de prova e o objetivo que ele falhou em descarregar.

### `Commutativity { left, right }` — equação algébrica {#commutativity-left-right-algebraic-equation}

Caminho: `validate_commutativity` → `is_commutative_pair`.

O operador deve constar em uma lista branca de operadores
matematicamente comutativos: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`,
`BitAnd`, `BitOr`, `BitXor`. Qualquer outro operador (notadamente `Sub`,
`Div`, `Imply`, `Lt`, `Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`)
retorna falso no verificador estrutural mesmo quando os operandos estão
sintaticamente trocados. Sem esse portão, provas de «comutatividade» de
`5 - 3 = 3 - 5` eram aceitas.

O ramo `Call` de `is_commutative_pair` retorna falso incondicionalmente —
funções arbitrárias definidas pelo usuário não são presumidas
comutativas pelo validador. Registrar funções comutativas específicas é
uma extensão futura.

### `QuickExplain { unsat_core, explanation }` — conclusão de núcleo insatisfatível {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Caminho: `validate_quick_explain`.

A semântica de QuickExplain: a conjunção de `unsat_core` é
insatisfatível, portanto a regra conclui `False`. A conclusão é o literal
`false` independentemente do tamanho do núcleo. Antes da correção,
apenas o ramo de núcleo vazio verificava `expected == False`; o ramo não
vazio caía em aceitação incondicional, de modo que um usuário podia
fornecer qualquer lista `unsat_core` e afirmar proposições arbitrárias.

Após a correção, o portão é uniforme: `expr_eq(make_false(), expected)`
tanto para núcleos vazios quanto para não vazios. A incompatibilidade
retorna um diagnóstico nomeando o tamanho do núcleo e o que o usuário
afirmou.

A solidez completa de núcleo insatisfatível — reverificar a conjunção
com SMT para confirmar que ela realmente é insatisfatível — é tratada
separadamente.

### `ApplyDef { def_proof, original, name }` — desdobramento de definição {#applydef-defproof-original-name-definition-unfolding}

Caminho: `validate_apply_def`.

A semântica da regra é «desdobrar a definição `name` em `original` para
obter `expected`». O portão exige que `def_proof.conclusion()` seja um
`Binary { op: Eq, .. }` — a forma de uma igualdade definicional
`name == body`. Sem esse portão, um usuário podia parear qualquer prova de
`expected` com alegações arbitrárias de `original`/`name`; antes da
correção, `def_proof` podia concluir qualquer coisa desde que fosse igual
a `expected`.

A solidez completa de `apply-def` — verificar
`expected = original[name := body]` — exige maquinário de substituição e
é tratada separadamente. O portão de forma captura o uso indevido mais
comum: uma `def_proof` que nem sequer é uma igualdade definicional.

### `SkHack { formula, skolemized }` — forma da premissa de Skolemização {#skhack-formula-skolemized-skolemization-premise-shape}

Caminho: `validate_sk_hack`.

Skolemização é a transformação `∃x. P(x) → P(f(free_vars))`. O portão
exige que `formula.kind` seja `ExprKind::Exists { .. }` — caso contrário,
SkHack está sendo aplicado a uma fórmula não existencial e a regra não
pode disparar de modo sólido. Antes da correção, o parâmetro `formula`
era vinculado a `_` e completamente ignorado, de modo que um usuário podia
Skolemizar qualquer termo (literal `true`, uma expressão aritmética,
qualquer coisa) contanto que `skolemized == expected` correspondesse
sintaticamente.

A solidez completa de Skolemização — verificar
`skolemized = body[x := f(free_vars)]` para algum `f` fresco — exige
substituição de ordem superior e é tratada separadamente. O portão de
forma cobre o uso indevido mais comum: aplicar SkHack a uma fórmula que
não é existencial de forma alguma.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — reescritas de quantificadores {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Caminho: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Cada regra possui um pré-requisito estrutural sobre sua fórmula de
entrada:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` exige que a entrada seja um
  `Binary { left, right, .. }` em que pelo menos um operando é um
  quantificador. Caso contrário, não há nada a puxar para fora.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` exige um quantificador cujo
  corpo seja um `Binary { .. }`. Caso contrário, não há estrutura interna
  para empurrar o quantificador para dentro.
- **ElimUnusedVars**: `∀x.P → P` (quando x ∉ FV(P)) exige que a entrada
  seja um quantificador. Fórmulas não quantificadas não têm nada a
  eliminar.

Antes da correção, todos os três validadores tinham seu parâmetro
`_formula` vinculado a `_` e o ignoravam por completo; apenas
`result == expected` era verificado. Um usuário podia aplicar qualquer
uma dessas «reescritas» a um literal `true` e a regra passava. Após a
correção, cada regra rejeita entradas com incompatibilidade de forma com
um diagnóstico nomeando a fórmula que falhou na verificação de forma.
Verificações completas de variáveis livres / frescor são tratadas
separadamente.

### `IffOEq { iff_proof, left, right }` — bicondicional para igualdade orientada {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Caminho: `validate_iff_oeq`.

Após validar `iff_proof` internamente e verificar a forma da afirmação
`(left = right) == expected`, o portão verifica se
`iff_proof.conclusion()` é estruturalmente
`Binary { op: Iff | Eq, left: l, right: r }` onde `l == left` e
`r == right`. Sem esse portão, um usuário podia parear uma prova iff de
`P <=> Q` com uma afirmação `A = B` para `A`, `B` não relacionados —
antes da correção, a incompatibilidade era aceita pois `iff_proof`
validava internamente e `(A = B) == expected` correspondia.

A simetria NÃO é inferida silenciosamente: `B <=> A` não satisfaz uma
afirmação de `A = B` mesmo que a igualdade seja comutativa, porque o
portão verifica a forma estrutural em vez de equivalência semântica —
simetria explícita deve vir de um passo de prova separado.

### `Distributivity { formula }` — equação algébrica {#distributivity-formula-algebraic-equation}

Caminho: `validate_distributivity` → `is_distributivity_shape`.

A fórmula deve corresponder estruturalmente a uma das formas canônicas
de distributividade para um dos pares de operadores (externo, interno)
reconhecidos:

| Externo  | Interno  | Domínio          |
|----------|----------|------------------|
| `Mul`    | `Add`    | aritmético       |
| `And`    | `Or`     | lógico           |
| `Or`     | `And`    | lógico, dual     |
| `BitAnd` | `BitOr`  | bit a bit        |
| `BitOr`  | `BitAnd` | bit a bit, dual  |

Ambas as direções são verificadas: distributividade à esquerda
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` e distributividade à
direita `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`. A
comparação de subexpressões usa `expr_eq`, de modo que subexpressões
arbitrárias funcionam — a regra é estrutural, não literal. Uma fórmula
como `BoolLit(true)` não corresponde a nenhuma forma e é rejeitada.

### Condições de regras de reescrita — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Caminho: `validate_rewrite_rule_application` → para cada
`rule.conditions[i]`: `discharge_rewrite_condition`.

Uma reescrita condicional (por exemplo, `safe_div(a, b) → a / b`
exigindo `b ≠ 0`) só é sólida quando cada condição instanciada é
verdadeira. O portão aceita exatamente quatro formas:

1. O literal `true`.
2. A igualdade reflexiva `x == x`.
3. A condição corresponde a um axioma registrado.
4. A condição corresponde a uma hipótese atualmente em escopo.

Qualquer outra coisa retorna
`ValidationError::RewriteError { "unverified condition" }` nomeando a
condição. Não há aceitação silenciosa — sem uma dessas correspondências
estruturais, a reescrita é rejeitada com uma dica de remediação
apontando para `register_axiom` / `add_hypothesis`.

### `recheck_with_smt` — traduzindo hipóteses {#recheckwithsmt-translating-hypotheses}

Caminho: `recheck_with_smt`.

Cada hipótese em escopo é traduzida para uma expressão SMT por meio do
tradutor compartilhado e asserida no solucionador. Hipóteses que não se
traduzem de forma limpa são ignoradas (conservador sólido — opera sem
aquela suposição em vez de asserir verdade vacua). Antes da correção, o
laço vinculava uma nova `Bool::new_const(name)` e asseria **isso**,
descartando completamente a proposição da hipótese. O solucionador via
toda hipótese como `h0 := true` independentemente do conteúdo;
reverificações que deveriam ter encontrado contraexemplos passavam
silenciosamente.

### `recheck_with_smt` — rastreamento de sorts para variáveis livres {#recheckwithsmt-sort-tracking-for-free-variables}

Caminho: `interpolation::quantifier_eliminate`.

Percorre a AST da fórmula por meio de
`collect_typed_variables_from_bool` para coletar o sort real de cada
variável (Int, Bool, Real, Bool, …). A construção de variáveis vinculadas
usa `Dynamic::fresh_const(name, &sort)` para que o quantificador
existencial vincule as mesmas constantes SMT que aparecem livres no
corpo. Antes da correção, todas as variáveis recebiam `Bool` por padrão,
o que deixava a tática de QE operando sobre um quantificador vacuo (o
SMT distingue constantes por nome E sort, portanto `Bool::new_const("x")`
não vincula um `Int::new_const("x")` livre).

## Contexto de hipóteses {#hypothesis-context}

`HypothesisContext::iter_propositions` percorre todas as hipóteses em
todos os escopos, fornecendo ao código de verificação de solidez uma
maneira O(n) de reconhecer que uma proposição-alvo está atualmente
assumida, independentemente do nome ao qual foi vinculada. Usado por
`discharge_rewrite_condition` e por portões ad-hoc que precisam
reconhecer uma condição instanciada como já estando em contexto.

## Hipóteses tipadas como Bool {#bool-typed-hypotheses}

O motor de busca de provas mantém um registro
`bool_typed_hypotheses: HashSet<Text>` populado externamente. Os
chamadores registram uma hipótese como Bool por meio de
`register_bool_hypothesis(name)`. Quando o fluxo `cases_on h` encontra
uma hipótese em forma de `Path` cujo nome está nesse conjunto, ele divide
em dois subobjetivos: um carregando `hyp == true` e outro carregando
`hyp == false` como hipóteses derivadas (não literais booleanos puros —
as igualdades conectam o ramo escolhido de volta à variável sendo
analisada).

O motor é entregue com o registro vazio: não há heurísticas embutidas do
tipo «este nome parece um Bool». A natureza Booleana provém do contexto de
tipagem do chamador.

## Metadados de tipos variantes {#variant-type-metadata}

Um único registro, `variant_map: HashMap<TypeName, Vec<CtorName>>`
populado via `register_variant_type(type_name, ctors)`, orienta
múltiplos portões:

- **Análise de casos por construtor** (`try_cases_on`): um `Call` cujo
  cabeçalho está em alguma variante registrada produz um subobjetivo por
  construtor registrado daquela variante.
- **Inferência de tipo de variável** (`infer_variable_type`): percorre o
  objetivo e as hipóteses em busca de formas `var == Ctor(...)`, consulta
  `Ctor` em `variant_map` e retorna o tipo pai. Sem heurísticas de nome,
  sem padrão para «Nat».
- **Consulta de construtores para indução** (`get_type_constructors`):
  lê os nomes dos construtores no registro; metadados de argumentos
  recursivos vêm do registro paralelo `variant_recursive_args` populado
  via `register_variant_recursion`.

O motor de provas não carrega nenhum conhecimento embutido de nomes de
tipos da stdlib. Toda decisão consciente de tipos variantes flui através
dos registros.

## Lendo um diagnóstico de solidez {#reading-a-soundness-diagnostic}

Quando um portão dispara, o diagnóstico carrega informações suficientes
para localizar o passo de prova infrator e a remediação. Formas típicas:

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

Cada diagnóstico nomeia o que falhou, o porquê e a chamada de API que o
corrige. O validador nunca emite um genérico «proof failed» — se a tática
do usuário está errada, ele sabe qual portão disparou.

## Adicionando uma nova regra {#adding-a-new-rule}

Ao implementar `validate_<new_rule>`:

1. Identifique a **premissa estrutural** da qual a regra depende (por
   exemplo, «a fórmula deve ser uma igualdade com duas metades», «a
   premissa deve ser quantificada»).
2. Implemente essa premissa como um predicado `is_<shape>` separado para
   que possa ser exercitada de modo independente em testes.
3. A função validadora chama `is_<shape>(args)` primeiro; em caso de
   incompatibilidade, retorna `ValidationError::ValidationFailed` com um
   diagnóstico que nomeia a forma real e a forma esperada.
4. **Nunca** retorne `Ok(expected.clone())` após uma passagem sem
   efeito. O ramo abrangente de `apply_inference_rule` foi a fonte de
   múltiplos vazamentos de solidez (veja as suítes de regressão
   `inference_rule_soundness.rs` e `commutativity_soundness.rs`)
   precisamente porque tomou esse atalho.

## Corpus de testes de regressão {#regression-test-corpus}

Cada portão é travado por um teste de regressão que constrói um termo de
prova que antes da correção teria passado silenciosamente e afirma que o
comportamento pós-correção o rejeita. O corpus reside na suíte de testes
`verification`:

- `inference_rule_soundness.rs` — regras desconhecidas + aridade +
  portões de forma de quantificadores.
- `hypothesis_content_check.rs` — portão de conteúdo de hipótese.
- `rewrite_condition_soundness.rs` — portão de reescrita condicional.
- `recheck_smt_hypothesis_translation.rs` — contexto de reverificação SMT.
- `expr_eq_alpha_equivalence.rs` — α-equivalência em
  `expr_eq_with_binding`.
- `commutativity_soundness.rs` — lista branca de operadores comutativos.
- `exact_tactic_soundness.rs` — verificação estrutural de `exact`.
- `vcgen_errdefer_normal_path.rs` — `errdefer` sem efeito no caminho
  normal.
- `iff_oeq_soundness.rs` — vínculo entre `iff_proof` e o par afirmado em
  `IffOEq`.
- `apply_def_soundness.rs` — portão exigindo que `def_proof` conclua
  igualdade em `ApplyDef`.

Em todo o corpus, todo caminho do tipo «por enquanto, apenas confie no
usuário» documentado no código-fonte possui pelo menos um teste negativo
que exercita o portão de solidez.
