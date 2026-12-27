---
title: Depurando uma falha SMT
description: "Quando o solver não consegue provar sua obrigação — um guia de diagnóstico."
locale: "pt-br"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/pt-br/docs/cookbook/smt-debug"
---

# Depurando falhas SMT {#debugging-smt-failures}

Você adicionou `@verify(formal)` a uma função, o compilador diz que o
solver não consegue provar a pós-condição e você não sabe o motivo. Esta
página é o guia de diagnóstico.

## Início rápido {#quick-start}

Compare um contraexemplo que falha com uma pós-condição `@verify(formal)`
corrigida (`result >= 0`) que é descarregada sem erros no SMT:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Os quatro estados {#the-four-states}

| O solver responde | Significado | Sua ação |
|---|---|---|
| `unsat` | a obrigação é verdadeira | nada — a compilação prossegue |
| `sat` + contraexemplo | **falsa** — a obrigação pode ser violada | corrija o código ou enfraqueça o contrato |
| `unknown` | não conseguiu decidir a tempo / difícil demais | torne a obrigação mais simples |
| timeout | não terminou dentro de `solver_timeout_ms` | simplifique ou aumente o orçamento |

### Leia o contraexemplo {#read-the-counter-example}

`verum verify` imprime um relatório por função em vez de um diagnóstico
ancorado no código-fonte. Por exemplo, verificar
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` produz:

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Não há linha de código-fonte nem cursor — o contraexemplo é uma lista plana
de vinculações sob `Counterexample:`, e é a entrada violadora *mais fraca*
que o solver encontrou ao verificar a função simbolicamente, não necessariamente
um valor ligado a algum ponto de chamada específico. Para uma obrigação no estilo
de `push`, você leria o mesmo formato, com os campos de `self` e o valor inserido
no lugar de `result`/`x`.

Muitas vezes o contraexemplo revela um caso de borda que você não havia
considerado (estouro de inteiro, coleção vazia, NaN).

### Flags de diagnóstico {#diagnostic-flags}

Peça ao provador que narre o que fez:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Cada linha nomeia a tática, o objetivo enfrentado e o resultado; um
`apply` informa adicionalmente como o lema foi instanciado e, em caso de
falha, ambos os lados da unificação. Isso distingue as duas falhas que
parecem idênticas de fora: um objetivo que é *difícil* e um objetivo que
está *sem restrições* porque seu predicado nunca foi refletido.

Use `verum verify --dump-smt <DIR>` para salvar as consultas SMT-LIB geradas
para inspeção offline e `--check-smt-formula <FILE>` para reproduzir uma única consulta.

Meça o tempo de cada obrigação:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← lento
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problema
```

### Guia — "o solver não consegue provar uma obrigação verdadeira" {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Ela é realmente verdadeira? {#1-is-it-actually-true}

Óbvio, mas essencial. Rastreie manualmente; escreva um teste de propriedade:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Se o teste de propriedade encontrar um contraexemplo, a afirmação é falsa.

#### 2. Invariante ausente {#2-missing-invariant}

Para laços: as cláusulas `invariant` devem implicar a pós-condição
quando combinadas com a condição de saída. Omissões comuns:

- Limites da variável de laço (`0 <= i && i <= n`).
- Invariantes de acumulador (`sum == i * (i+1) / 2`).
- Invariantes estruturais (`xs.iter().take(i).all(|x| pred(x))`).

Escreva o estado pós-laço como uma conjunção; cada parte da conjunção precisa
de suporte explícito de um invariante.

#### 3. `decreases` ausente {#3-missing-decreases}

O término de laços não é provado automaticamente para laços complexos.
Forneça uma cláusula explícita `decreases measure;`.

#### 4. Problemas com quantificadores {#4-quantifier-trouble}

`forall x: Int. P(x)` — sem limites — força o solver a sintetizar
instanciações. Limite-o:

```verum
forall i in 0..n. P(i)               // tem limites
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Aritmética não linear {#5-nonlinear-arithmetic}

Diferentes adaptadores de solver variam em capacidade não linear. O roteador
de capacidades já direciona objetivos não lineares para o adaptador mais
forte disponível, mas, se isso ainda não for suficiente, escale:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` adiciona síntese mais profunda de invariantes sobre o
portfólio SMT formal, e `@verify(reliable)` faz verificação cruzada dos
vereditos do solver entre múltiplos adaptadores. Caso contrário, forneça
lemas que linearizem o raciocínio.

#### 6. O auxiliar nunca foi refletido {#6-the-helper-never-reflected}

Se o predicado chama um auxiliar, esse auxiliar deve se qualificar para
reflexão (puro, expressão única, parametrizado). Caso contrário, o solver
vê uma função não interpretada que não consegue expandir — e o objetivo
fica sem restrições em vez de difícil. Os avisos de reflexão indicam a
folha que falhou.

Consulte [Funções lógicas](/pt-br/docs/cookbook/logic-functions).

#### 7. Muitas obrigações em uma função {#7-too-many-obligations-in-one-function}

Divida a função. Cada obrigação é resolvida de forma independente; objetivos
menores são mais fáceis.

### Guia — "o tempo limite do solver esgota" {#playbook-solver-times-out}

1. **Aumente o orçamento** (temporariamente, para verificar se é uma questão
   de limite rígido):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Simplifique o corpo**. Extraia computações intermediárias para
   funções auxiliares com seus próprios contratos. Divida pós-condições
   conjuntivas.

3. **Escale a estratégia**:

   ```verum
   @verify(thorough)    // portfólio SMT formal + verificação completa de invariantes
   @verify(reliable)    // concordância entre solvers em múltiplos adaptadores
   @verify(certified)   // certificado de prova reverificado pelo núcleo de provas
   ```

   O roteador de capacidades já direciona objetivos não lineares / de strings /
   de busca de modelos finitos para o adaptador mais forte disponível e objetivos
   de LIA / vetores de bits / arrays para o mais barato, portanto você não
   precisa fixar um backend — escalar a estratégia é a alavanca certa.

4. **Forneça dicas indutivas**:

   ```verum
   // Prove um lema separadamente; use-o dentro da prova principal.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Use `assume` apenas como premissa `unsafe` de último recurso** (prefira
   um `lemma` provado ou um `assert(...)` verificado sempre que possível —
   um `assume` falso é comportamento indefinido em tempo de execução):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: o invariante do chamador garante `condition_that_holds` aqui.
   unsafe { assume(condition_that_holds); }
   // ... restante da função ...
   ```

### Guia — "o contraexemplo está estranho" {#playbook-counter-example-is-weird}

«Estranho» geralmente significa uma destas situações:

- **Estouro de inteiro**: `Int` tem 64 bits; o contraexemplo pode
  envolver valores próximos de `Int.MAX`. Adicione limites explícitos.
- **NaN / infinito**: Números de ponto flutuante permitem NaN, que é ≠ de tudo.
  Use a guarda `is_finite()`.
- **Coleção vazia**: tamanhos zero quebram muitos invariantes. Adicione um
  refinamento `self.len() > 0` ou trate o caso vazio.
- **Campo fantasma**: um campo cujo valor não tem restrições. Adicione um
  invariante ligando-o ao estado observável.

### Guia — "discordância entre solvers" {#playbook-solver-disagreement}

Com `@verify(reliable)`, múltiplos adaptadores de solver verificam a mesma
obrigação e devem concordar. Se dois retornarem vereditos conflitantes,
trata-se de um possível bug no solver e não de um defeito no seu código.
Ação:

1. **Inspecione as consultas brutas e o rastreamento de protocolo** com
   `verum verify --dump-smt <DIR>` e `verum verify --solver-protocol`.
2. **Verifique se houve timeouts** — às vezes `unknown` sob limites de
   recursos manifesta-se de forma diferente entre adaptadores.
3. **Registre um bug** com o reprodutor mínimo — tanto para o Verum quanto
   para o mantenedor do solver a montante.

### Dicas gerais {#general-tips}

- **Comece pequeno**: verifique uma função curta por completo antes de
  adicionar `@verify(formal)` em todo o projeto.
- **Prova incremental**: prove subafirmações como `lemma`s nomeados que o
  teorema principal pode usar com `apply`.
- **Atenção ao cache**: se você editar apenas o corpo e o solver reclamar de
  repente, tente `verum smt-stats --reset`.
- **Imprima informações de depuração**: execute
  `VERUM_TRACE_PROOFS=1 verum verify <file>` para rastreamentos de busca
  de táticas, `verum verify --solver-protocol <file>` para registrar cada
  comando e resposta do solver (`[→]` / `[←]`) em stderr, ou
  `verum verify --profile-obligation --function <name> <file>` para medir
  o tempo de cada cláusula de contrato em uma função.

### Veja também {#see-also}

- **[Verificação → roteamento SMT](/pt-br/docs/verification/smt-routing)** —
  qual solver trata o quê.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — quando SMT
  não basta, escreva uma prova.
- **[Arquitetura → pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)**
  — arquitetura interna do subsistema de verificação SMT.
