---
sidebar_position: 7
title: "Tier — posicionamento de execução"
description: "A primitiva Tier: onde o código de um cog é executado (Interp, Aot, Gpu, Check, MultiTier). Incompatibilidades de nível sem pontes explícitas disparam AP-004."
slug: "/pt-br/docs/architecture-types/primitives/tier"
locale: "pt-br"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — posicionamento de execução {#tier-execution-placement}

Um **nível** (`tier`) no ATS-V é o posicionamento de execução do código
de um cog: onde o tempo de execução realmente executa o bytecode? O
modelo de execução de Verum carrega múltiplos níveis que compartilham o
bytecode VBC como RI canônica, enquanto diferem na compilação e no
despacho:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Cinco variantes:

- **Interp** — interpretador de Nível 0. Inicialização instantânea, sem compilação.
- **Aot** — binário nativo ahead-of-time de Nível 1 via LLVM.
- **Gpu** — compilação direcionada à GPU por meio do backend de rebaixamento para GPU.
- **Check** — apenas verificação de tipos e análise estática; nenhum código executável é emitido.
- **MultiTier(...)** — código que visa simultaneamente múltiplos níveis listados.

Um cog declara seu nível via `@arch_module(at_tier: Tier.Aot)`.
Composições de níveis incompatíveis e chamadas entre níveis disparam
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Alinhamento entre os dois lados"}
A variante somente-verificação é grafada `Tier.Check` tanto em
`core.architecture.types.Tier` quanto em `verum_kernel::arch::Tier::Check`,
e analisada sintaticamente por `verum_kernel::arch_parse::parse_tier`. Qualquer nome
de variante não reconhecido falha na análise sintática com
`ArchParseError.UnknownVariant`. Veja o
[teste de pino entre os dois lados](../cross-side-pin.md) para a
disciplina de alinhamento.
:::

## 1. O panorama dos níveis de execução {#1-the-execution-tier-landscape}

Os caminhos de execução de Verum compartilham o bytecode VBC como a
representação intermediária canônica:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

A representação em bytecode é compartilhada enquanto o despacho, a
latência de inicialização e as características de execução diferem por
backend. Veja [Níveis e Perfis de Execução](../../architecture/runtime-tiers.md)
para os limites atuais de execução de backend e lacunas conhecidas de
paridade entre interpretador e AOT.

## 2. `Tier.Interp` — o interpretador {#2-tier-interp-the-interpreter}

O interpretador de Nível 0 executa o bytecode VBC diretamente:

- **Inicialização:** imediata, sem uma etapa de compilação LLVM.
- **Velocidade em regime permanente:** vazão do interpretador, adequada
  a trabalho interativo.
- **Casos de uso:** iteração de desenvolvimento, REPL, scripts e ciclos
  rápidos de retorno.

Cogs declarados `Tier.Interp` comunicam execução interpretada como seu
posicionamento arquitetural.

## 3. `Tier.Aot` — o compilador AOT {#3-tier-aot-the-aot-compiler}

O caminho de Nível 1 rebaixa o bytecode VBC para LLVM IR e emite um
binário nativo:

- **Inicialização:** compilação LLVM ahead-of-time, amortizada por
  compilações incrementais.
- **Velocidade em regime permanente:** meta de paridade com C nativo
  (barra de 1×).
- **Casos de uso:** binários de produção, serviços de longa duração e
  código sensível a desempenho.

Cogs não anotados assumem por padrão `Tier.MultiTier([Tier.Interp, Tier.Aot])`
(correspondendo a `shape_default_for_unannotated()`), enquanto módulos de
produção que nunca devem recair para execução interpretada fixam
`Tier.Aot` explicitamente. O runtime AOT deve obedecer ao
[contrato sem libc](/pt-br/docs/architecture/no-libc-architecture):
chamadas de sistema diretas no Linux/FreeBSD, `libSystem` no macOS,
`kernel32`/`ntdll` no Windows e recursos bare-metal em alvos embarcados.
Selecionar `Tier.Aot` não prova conformidade por si só: lacunas de
runtime e vinculador permanecem, e o artefato resultante precisa de
inspeção.

## 4. `Tier.Gpu` — rebaixamento para GPU {#4-tier-gpu-gpu-lowering}

O nível GPU designa compilação e execução direcionadas à GPU:

- **Inicialização:** tempo de compilação do backend GPU.
- **Regime permanente:** execução paralela, vetorizada e nativa em GPU.
- **Casos de uso:** operações tensoriais, simulações paralelas e cargas
  de trabalho paralelas em dados.

O nível GPU oferece suporte a um subconjunto de operações VBC. No
interpretador de Nível 0, `GpuSubOpcode::Launch` e
`GpuSubOpcode::LaunchCooperative` atuam como stubs de fallback em CPU
retornando `0`, `GpuSubOpcode::LaunchMultiDevice` executa um simulador
de threads em CPU e sub-opcodes de GPU desconhecidos retornam
`NotImplemented`; cargas de trabalho nativas de GPU compilam pelo
caminho de backend AOT/GPU (`verum run --aot --gpu` ou `verum build`).

## 5. `Tier.Check` — apenas interpretação abstrata {#5-tier-check-abstract-interpretation-only}

O nível Check verifica o cog estaticamente sem emitir código executável.
Usado para:

- Cogs de especificação cujo papel é documentar uma interface ou teoria.
- Cogs de esboço (*stub*) aguardando implementação em tempo de execução.
- Andaimes de verificação estática que nunca rodam em tempo de execução.

Um cog `Tier.Check` é admissível em tempo de verificação e auditoria,
mas não produz artefato em tempo de execução. Como
`tier_compatible_with(Tier.Check, other)` retorna `false` para todo
nível executável (`Interp`, `Aot`, `Gpu`), compor um cog `Tier.Check`
com um cog executável dispara `AP-004`.

## 6. `Tier.MultiTier([...])` — alvos multinível {#6-tier-multitier-multi-tier-targets}

Um cog que legitimamente visa múltiplos níveis — por exemplo, uma
biblioteca matemática usada tanto no Nível 0 (para avaliação no REPL)
quanto no Nível 1 (para produção) — declara
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.

Sob `tier_compatible_with` (e
`verum_kernel::arch::Tier::compatible_with` no núcleo), um
cog `MultiTier` compõe diretamente com qualquer cog cujo nível apareça em
sua lista permitida sem disparar `AP-004`. Quando dois shapes
`MultiTier` compõem sob `A ⊗ B`, suas listas de níveis permitidos são
intersectadas.

## 7. A verificação de mistura de níveis {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) dispara quando um cog no nível `T1`
depende de ou se compõe com um cog em um nível incompatível `T2` (isto é,
`!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // dispara AP-004 quando repl_helpers é Tier.Interp
}
```

Quando `AP-004` disparar, resolva a incompatibilidade fazendo um dos
seguintes:

1. Remova a dependência entre níveis (código de produção não deve
   depender de auxiliares exclusivos do interpretador).
2. Promova o cog chamado para `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   quando ambos os níveis forem genuinamente suportados.
3. Documente uma fronteira de ponte explícita com `@bridge_tier(...)`
   (veja a §8 abaixo sobre a conexão atual no compilador).

## 8. O atributo `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Quando uma fronteira entre níveis é intencional, Verum reconhece o
atributo tipado `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

O analisador sintático de atributos
(`verum_kernel::arch_parse::parse_bridge_tier`) valida ambos os
argumentos nomeados obrigatórios (`from` e `to`) contra `Tier` e produz
um valor `verum_kernel::arch::BridgeTier` (atualmente exercitado apenas
em testes de unidade do núcleo, ainda sem chamadores no compilador ou na
CLI).

:::caution{title="Limitação atual"}
`parse_bridge_tier` ainda não está conectado ao compilador ou ao driver
da CLI, o compilador não sintetiza automaticamente um thunk de
transição em tempo de execução de AOT para interpretador no ponto de
chamada, e `check_tier_mixing` verifica
`verum_kernel::arch::Tier::compatible_with` sobre os shapes de módulo
declarados e `callee_tiers` dos pares resolvidos sem consultar
`@bridge_tier(...)`. Para código compartilhado entre compilações
interpretadas e nativas, prefira `Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Interação entre Tier e Ciclo de Vida CVE {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` não emite código executável, ao passo que
`Lifecycle.Theorem(...)` compromete-se com o fechamento CVE+ completo
em todos os três eixos — Construtivo (`C`), Verificável (`V`) e
Executável (`E`).

Duas verificações independentes impõem essa fronteira:

- **`AP-004 TierMixing`:** `Tier.Check` é incompatível com
  `Tier.Interp`, `Tier.Aot` e `Tier.Gpu`, impedindo que um módulo de
  especificação somente-verificação entre silenciosamente em uma
  composição executável.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** qualquer
  cog que declare `Lifecycle.Theorem(...)` deve fornecer todos os três
  eixos CVE (`constructive`, `verifiable_strategy` e `executable`),
  independentemente da flag `strict`.

Um módulo de especificação somente-verificação sem um artefato
executável usa, portanto, `Lifecycle.Definition` ou
`Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Ortogonalidade entre Tier e Foundation {#10-tier-and-foundation-orthogonality}

Tier e [Foundation](./foundation.md) são ortogonais — toda combinação é
admissível:

| Foundation | Tier | Uso típico |
|------------|------|------------|
| ZfcTwoInacc | Aot | Código de produção |
| ZfcTwoInacc | Interp | Scripts de desenvolvimento |
| Hott | Check | Pesquisa somente-teorema |
| Cic | Aot | Código de produção verificado |
| Cubical | Interp | REPL com avaliador cúbico |

As tabelas de compatibilidade para Foundation e Tier são independentes.
Um cog em `(Foundation.Hott, Tier.Aot)` está sujeito às restrições de
extração AOT de HoTT (o fragmento construtivo suporta extração). O
contrato sem libc do runtime AOT gerado é um requisito adicional de
implementação e de artefato; a verificação de tipos por si só não prova
que a saída vinculada o satisfaz.

## 11. Referências cruzadas {#11-cross-references}

- [Primitiva Stratum](./stratum.md) — o estrato de admissibilidade
  lógica imposto por `AP-011 AbsoluteBoundaryAttempt` (e
  `CorpusInvariant.NoLAbsClaim`).
- [Primitiva Lifecycle](./lifecycle.md) — a taxonomia CVE de 7 símbolos
  que interage com Tier.
- [Primitiva Foundation](./foundation.md) — o perfil metateórico
  ortogonal a Tier.
- [Antipadrão AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Arquitetura → níveis de execução](../../architecture/runtime-tiers.md)
  — detalhes em nível de implementação de cada nível.
- [Arquitetura → bytecode VBC](../../architecture/vbc-bytecode.md)
  — a RI compartilhada.
