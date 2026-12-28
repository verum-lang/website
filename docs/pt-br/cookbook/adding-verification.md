---
title: "Adicionando @verify(formal) a uma função existente"
description: "Leve uma função comum pela escada de verificação."
locale: "pt-br"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/pt-br/docs/cookbook/adding-verification"
---

# Adicionando `@verify(formal)` {#adding-verify-formal}

O código existente já recebe `@verify(static)` — fluxo de dados + CBGR +
refinamentos básicos. Veja como promover uma função até a verificação SMT.

## Início rápido {#quick-start}

Promova uma função auxiliar `clamp` para `@verify(formal)` com um refinamento
de parâmetro (`hi: Int { self >= lo }`) e cláusulas de pós-condição
(`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Níveis de verificação e cláusulas de laço {#verification-levels-summary}

| Anotação / cláusula | O que verifica | Custo típico | Quando usar |
|---|---|---|---|
| `@verify(runtime)` | Emite apenas asserções em tempo de execução (sem chamada ao SMT) | 0 ms na compilação | Prototipagem inicial e fronteiras dinâmicas |
| `@verify(static)` | Fluxo de dados, CBGR e verificações estruturais de tipos | &lt; 1 ms | Funções do dia a dia (caminho rápido padrão) |
| `@verify(fast)` | SMT roteado por capacidade com tempo limite curto (incógnitas não bloqueiam) | ~1–10 ms | Edição iterativa rápida com feedback |
| `@verify(formal)` | Prova SMT completa de `requires`, `ensures` e refinamentos | ~5–100 ms | Invariantes de produção e lógica de negócio |
| `@verify(thorough)` / `reliable` / `certified` | Corrida de portfólio, concordância entre solucionadores e certificados verificados pelo núcleo | 50 ms – segundos | Analisadores críticos de segurança, criptografia e alocadores |
| `invariant <pred>` / `decreases <expr>` | Invariante indutiva de laço + medida estrita de terminação | Provado em conjunto com `@verify(formal)`+ | Todo laço dentro de uma função formalmente verificada |

### Ponto de partida {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Passo 1 — declarar a invariante entre parâmetros {#step-1-state-the-cross-parameter-invariant}

`hi >= lo` é necessário para que `clamp` faça sentido. Codifique isso:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Chamadores que não conseguirem provar `hi >= lo` agora recebem um erro de compilação.

### Passo 2 — adicionar pós-condição {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Passo 3 — ativar o SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Compile e verifique:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Pronto — o roteador de capacidades despachou para a camada SMT e a pós-condição
foi provada em todos os ramos.

### Promovendo um laço — adicionar invariantes {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Três ingredientes:

- **`invariant`** vale na entrada do laço e após cada iteração.
- **`decreases`** diminui estritamente a cada iteração — prova a terminação.
- A invariante + a condição de saída do laço `!(i < n)` implica a pós-condição.

### Promovendo para verificação minuciosa e entre solucionadores {#graduating-to-thorough-and-cross-solver-verification}

Para o 1% crítico do seu código, vá além de `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** combina verificação SMT completa com checagem mais
  profunda de invariantes de laço e de tipo.
- **`@verify(reliable)`** verifica a obrigação em múltiplos adaptadores de
  solucionador e exige que eles concordem; qualquer discordância falha a
  verificação com diagnósticos.

### Quando o SMT falha {#when-smt-fails}

Modos de falha comuns e correções:

**"Timeout after 10000ms (limit 10000ms)"** (o timeout padrão é `10_000` ms): quantificador não limitado, não linearidade
pesada ou um predicado que o solucionador não consegue decompor.

- Adicione uma asserção intermediária: `assert(helper_lemma());` — divide
  a prova.
- Mova um predicado complexo para uma função refletida nomeada que o solucionador
  possa reutilizar.
- Escale para `@verify(thorough)` (verificação formal + checagem completa de
  invariantes) ou `@verify(reliable)` (concordância entre solucionadores), ou
  forneça dicas explícitas de `lemma` e provas por táticas via `@verify(proof)`.
- Limite os quantificadores: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: o solucionador encontrou uma entrada que viola
o contrato.

- Leia o contraexemplo com atenção — às vezes o contrato está
  errado, não o código.
- Ou o código está errado para um caso que você não havia considerado.

**"Cannot prove termination"**: `decreases` ausente ou incorreto.

- Toda medida bem-fundada funciona: `n - i`, `xs.len()`, ou medidas
  lexicográficas separadas por vírgula (`decreases xs.len(), ys.len()`).
- Para recursão incomum, forneça `decreases measure_fn(&inputs)`.

### Dica de fluxo de trabalho {#workflow-tip}

Comece estrito, afrouxe se necessário:

```
@verify(runtime)      →   protótipo; apenas asserções em tempo de execução
@verify(static)       →   padrão; análise conservadora de fluxo de dados
@verify(fast)         →   SMT limitado
@verify(formal)       →   portfólio SMT completo
@verify(proof)        →   prova por tática do usuário
@verify(thorough)     →   formal + invariantes completas
@verify(reliable)     →   concordância entre solucionadores
@verify(certified)    →   certificado de prova reverificado pelo núcleo
```

E continue descendo os itens pela lista conforme o código amadurece.

### Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)**
- **[Roteamento SMT](/pt-br/docs/verification/smt-routing)** — como os adaptadores de solucionador são escolhidos.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)**
  — passo a passo completo com invariantes de laço.
