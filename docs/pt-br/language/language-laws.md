---
sidebar_position: 34
title: Leis da Linguagem
description: "Regras de boa formação que tornam classes inteiras de defeitos inexprimíveis — horizonte de visibilidade de construtores e clareza em igualdade booleana."
locale: "pt-br"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/pt-br/docs/language/language-laws"
---

# Leis da Linguagem {#language-laws}

A filosofia de design de Verum é que as garantias mais valiosas são
aquelas que a linguagem torna **inexprimíveis de violar** — não capturadas por um
linter, não reparadas pelo compilador, mas simplesmente ausentes da
linguagem. Esta página documenta as *leis da linguagem*: regras de boa formação
aplicadas sobre a gramática. Precedência e análise sintática nunca são
alteradas por uma lei — uma lei apenas rejeita programas cujo significado seria
silenciosamente surpreendente.

As leis são implantadas em três estágios: **warn** (o padrão — violações
compilam com um diagnóstico), **strict** (`VERUM_LANGUAGE_LAWS=strict` —
violações são erros) e, eventualmente, strict por padrão com uma
válvula de escape legada documentada. `VERUM_LANGUAGE_LAWS=legacy` as silencia
completamente.

:::caution{title="O modo é apenas uma variável de ambiente"}
Não existe uma flag `--language-laws`. `verum check --language-laws=strict`
encerra com `error: unexpected argument '--language-laws' found`; a
variável é lida uma vez por processo, portanto defina-a no comando:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn significa que o programa ainda compila, e a resolução questionável
ainda acontece.** Esse é o objetivo do estágio, e vale a pena
ver isso antes de ler as leis abaixo. Este arquivo não declara nada
e menciona um construtor que pertence a um tipo da biblioteca padrão que ele nunca
monta:

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Observe o que o modo strict faz e não faz: ele
retira a resolução fora do horizonte, de modo que o nome não tem mais nada
ao qual se vincular e a recusa chega como uma **variável não vinculada** (*unbound variable*) comum.
Ela não chega como `E430`, nem traz nenhuma das ajudas da lei
sobre "qualifique ou monte". Recorra ao texto do aviso quando precisar
saber *por que* um nome ficou sem vinculação sob o modo strict.

## Lei 1 — Horizonte de visibilidade de construtores {#law-1-constructor-visibility-horizon}

Um construtor de variante simples (não qualificado) só é legal quando seu tipo soma
proprietário está no *horizonte de montagem* (`mount`) do arquivo:

* o tipo é **declarado no mesmo arquivo**, ou
* o tipo é **nomeado por um `mount` explícito** do arquivo (diretamente,
  ou por meio de uma lista entre chaves — montar um nome de variante traz seu tipo
  proprietário para o horizonte), ou
* o tipo é um dos três **portadores do prelúdio**: `Maybe`,
  `Result`, `Ordering` — cujos construtores (`Some`, `None`, `Ok`,
  `Err`, `Less`, `Equal`, `Greater`) podem ser usados sem qualificação em qualquer lugar.

Fora do horizonte, escreva o construtor qualificado: `Type.Variant`.
Montagens com curinga (`mount m.*`) importam tipos e funções, mas **não**
estendem o horizonte de construtores não qualificados.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // no horizonte: montado explicitamente
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // qualificado: sempre legal
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: construtor simples fora do
                                // horizonte de montagem de seu tipo — escreva
                                // `SomeOtherEnum.StrayCase` ou monte-o.
                                // Um AVISO no estágio padrão: esta
                                // função compila, e `StrayCase`
                                // se vincula a qualquer proprietário que a
                                // resolução escolheu. Erro apenas sob
                                // `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Por quê {#why}

Dois módulos de biblioteca diferentes podem legitimamente reutilizar grafias de
variantes (`UoInsert` como uma operação de hook de atualização *e* como um evento de auditoria; uma
dúzia de tipos escrevendo uma variante `IoError`). Sem uma regra de horizonte,
resolver um construtor não qualificado exige heurísticas globais de desempate —
e qualquer heurística às vezes escolhe o proprietário errado *silenciosamente*,
construindo um valor do tipo errado ou com a tag errada. O
horizonte torna o proprietário um **fato local e determinístico do arquivo**:
ou exatamente um tipo montado declara o nome, ou o programa
o diz explicitamente.

Diagnósticos: `E430` (fora do horizonte, com uma sugestão listando
os proprietários candidatos) e `E431` (dois tipos no horizonte declaram o mesmo
construtor — qualifique para desambiguar).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: bare constructor 'Pending' is ambiguous between visible owners A, B
let y = A.Pending;    // qualificação explícita: sem ambiguidade
```

`E431` é emitido independentemente da ordem de declaração — trocar `A` e `B`
produz o mesmo diagnóstico de ambiguidade em vez de escolher silenciosamente um
proprietário. Sob o estágio **warn** padrão, o verificador de tipos relata `E431`
e o rebaixamento para bytecode ainda recusa um construtor ambíguo não resolvido;
sob `VERUM_LANGUAGE_LAWS=strict`, `E431` é um erro rígido. Fornecer um
tipo proprietário esperado (como um parâmetro de função ou anotação de retorno)
ou qualificar o construtor (`A.Pending`) resolve o problema de forma limpa.

## Lei 2 — Clareza em igualdade booleana {#law-2-boolean-equality-clarity}

Dentro de uma cadeia simples de `&&` / `||`, um `==` ou `!=` cujos **ambos os operandos
são `Bool`** deve ser colocado entre parênteses quando seu conjunto irmão também for um
átomo booleano:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // explícito: correto
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: é analisado como `a && (a == a)`,
                                // que é apenas `a` — com operandos Bool
                                // AMBAS as leituras passam na verificação de tipos,
                                // então a análise errônea é silenciosa
{
    a
}
```

Comparações comuns permanecem intactas — `x == a || x == b` e
`n >= 0 && flag == true` continuam exatamente como estão.

### Por quê {#why-1}

`==` tem precedência maior que `&&` em Verum, como na maioria das linguagens, e isso
não vai mudar — uma mudança de precedência reanalisaria silenciosamente
programas existentes, o único risco de migração pior do que qualquer erro.
O problema é mais restrito: quando os operandos são booleanos, *ambas*
as leituras passam na verificação de tipos, então nada avisa que o programa significa algo
diferente do que diz. Em cláusulas `requires`/`ensures` esse é o
pior modo de falha possível — uma lei booleana mal escrita pode se tornar uma
tautologia e ser *provada vacuosamente*. A lei converte essa divergência silenciosa
em `E432`, que imprime a análise real ao lado de ambas
as leituras entre parênteses.

## Lei 3 — Vinculação irrefutável {#law-3-irrefutable-binding}

Três posições vinculam exatamente uma vez contra exatamente um valor, portanto um
padrão usado em qualquer uma delas deve corresponder todas as vezes: um **parâmetro
de função** (comparado contra o que o chamador passar), um **`let`** simples
e uma **cláusula `let` de compreensão** (vinculada uma vez por linha).

```verum
let n = 5;
let 7 = n;                       // E429: um literal corresponde a um valor dentre muitos
let 1..=9 = n;                   // E429: um intervalo, mesma objeção
let 1 | 2 = n;                   // E429: uma alternativa pode falhar

set{ y for x in xs let 7 = x }   // E429: a cláusula vincula uma vez por linha
```

O caso refutável tem sua própria produção — `let … else { … }` — e uma
compreensão filtra com uma cláusula `if` *antes* de vincular:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Por quê {#why-2}

Um padrão que não corresponde não vincula nada, e nada avisa sobre isso. O
caso de parâmetro foi medido primeiro: `fn handle(Event.Keypress(code):
Event)` chamado com `Event.Click(999)` retornava um manipulador de variante bruto
de uma função declarada para retornar `Int` — não um pânico, não o payload,
um valor errado do tipo errado. O caso da compreensão é pior,
porque seu rebaixamento é uma vinculação incondicional sem teste de correspondência: a
vinculação mantém um espaço de payload não verificado e a primeira leitura de campo nela
desreferencia nulo.

Ao contrário das Leis 1 e 2, esta não é implantada em estágios — E429 é um erro em todas
as três posições, sem modo warn, porque não existe nenhuma leitura sob
a qual o programa pudesse funcionar como pretendido.

:::caution{title="A metade referente a variantes ainda não é aplicada"}
`let Maybe.Some(x) = v;` sem um `else` ainda é aceito e ainda
vincula um payload não verificado. Decidir a refutabilidade de uma variante exige
o tipo resolvido — `let UserId(n) = id;` em um newtype de variante única
sempre corresponde e deve permanecer legal — enquanto a verificação que levanta E429
lê a sintaxe do padrão. A árvore não contém nenhum
`let Type.Variant(…)` qualificado sem `else`, e os cinco
lugares que desestruturam um já usam `let … else`. O censo tem uma
linha, e o número que ele imprime é o que importa:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Cinco linhas para stderr, e `0` — nenhuma delas sem um `else`. Escreva dessa
forma sempre que o tipo tiver mais de uma variante.
:::

## Interação com a verificação {#interaction-with-verification}

As Leis 1 e 2 existem primeiramente para a superfície de provas. Um `ensures` vacuoso é
pior do que um que falha; um construtor vinculado ao proprietário errado
cria uma obrigação sobre o tipo errado. Sob
`@verify(thorough)` e o perfil determinístico, o modo strict dessas
leis é implícito. A Lei 3 não precisa de estágios — uma vinculação que não
aconteceu não pode carregar uma obrigação de prova sobre seu próprio valor.
