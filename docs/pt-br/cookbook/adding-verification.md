---
title: "Adicionando `@verify(formal)` a uma função existente"
description: "Leve uma função comum pela escada de verificação."
locale: "pt-br"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/pt-br/docs/cookbook/adding-verification"
---

# Adicionando `@verify(formal)` {#adding-verify-formal}

O código existente já recebe `@verify(static)` — fluxo de dados + CBGR +
refinamentos básicos. Veja como promover uma função até a verificação SMT.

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

Compilação:

```
[verify] clamp   ✓ (formal, 6 ms)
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

### Promovendo para portfólio {#graduating-to-portfolio}

Para o 1% crítico do seu código:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Executa múltiplos adaptadores de solucionador em paralelo e confirma que eles concordam.
Custo de compilação ~2× nessa função específica. Discordância → falha de CI com
diagnósticos detalhados.

### Quando o SMT falha {#when-smt-fails}

Modos de falha comuns e correções:

**"Timed out after 5000 ms"**: quantificador não limitado, não linearidade
pesada ou um predicado que o solucionador não consegue decompor.

- Adicione uma asserção intermediária: `assert(helper_lemma());` — divide
  a prova.
- Mova um predicado complexo para uma função refletida nomeada que o solucionador
  possa reutilizar.
- Escale para `@verify(thorough)` — executa em corrida os adaptadores de solucionador
  disponíveis e busca de provas baseada em táticas em paralelo; adaptadores diferentes
  lidam com aritmética não linear e strings com pontos fortes distintos, então a
  corrida frequentemente desbloqueia objetivos difíceis.
- Limite os quantificadores: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: o solucionador encontrou uma entrada que viola
o contrato.

- Leia o contraexemplo com atenção — às vezes o contrato está
  errado, não o código.
- Ou o código está errado para um caso que você não havia considerado.

**"Cannot prove termination"**: `decreases` ausente ou incorreto.

- Toda medida bem-fundada funciona: `n - i`, `xs.len()`, ordem de pares
  `(xs.len(), ys.len())` lexicográfica.
- Para recursão incomum, forneça `decreases measure_fn(&inputs)`.

### Dica de fluxo de trabalho {#workflow-tip}

Comece estrito, afrouxe se necessário:

```
@verify(runtime)      →   protótipo; apenas asserções
@verify(static)       →   padrão; gratuito
@verify(formal)          →   anote invariantes; a camada SMT prova
@verify(thorough)    →   crítico para segurança; múltiplos adaptadores
@verify(certified)    →   classe de núcleo; termo de prova obrigatório
```

E continue descendo os itens pela lista conforme o código amadurece.

### Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)**
- **[Roteamento SMT](/pt-br/docs/verification/smt-routing)** — como os adaptadores de solucionador são escolhidos.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)**
  — passo a passo completo com invariantes de laço.
