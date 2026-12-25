---
sidebar_position: 9
title: random — seguro vs determinístico
description: Dois tipos de aleatoriedade sob o mesmo nome, para que a escolha seja feita uma única vez, deliberadamente, na linha de mount.
status: partial
locale: "pt-br"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/pt-br/docs/stdlib/random"
---

# `core.random` — aleatoriedade, dividida pela garantia que carrega {#core-random-randomness-split-by-the-guarantee-it-carries}

Dois tipos de aleatoriedade vivem aqui, e escolher o errado é uma falha
silenciosa e total: a saída parece igualmente aleatória em um teste e em
um depurador. Eles ficam lado a lado, sob um mesmo nome, para que a escolha
seja feita uma única vez, deliberadamente, na linha de `mount`.

| módulo | garantia | usar para |
|---|---|---|
| `core.random.secure` | imprevisível para um adversário que tenha visto qualquer quantidade de saída anterior | todo sorteio que envolva segredos: chaves, nonces, IVs, sais, tokens de sessão, cegamento de compartilhamento de chave, tokens de redefinição |
| `core.random.deterministic` | uma semente reproduz todo o fluxo exatamente | Monte Carlo, simulação, testes de propriedade, embaralhamentos, inicialização de tensores |

## A regra de escolha {#the-choice-rule}

Se um adversário não puder prever o valor, use `secure`. Se uma execução
precisar ser repetível a partir de uma semente, use `deterministic`. Nada
precisa de ambos — um sorteio que deve ser imprevisível jamais pode ser
reprodutível.

Velocidade não é motivo para recorrer a `deterministic`: o CSPRNG da plataforma
custa uma syscall amortizada sobre um buffer, e todo protocolo real extrai
muito menos aleatoriedade do que calcula hashes.

Observar algumas saídas de `deterministic` (PCG, XorShift128+,
SplitMix64) revela seu estado interno, que é o que o torna inutilizável
para qualquer segredo — e exatamente o que o torna útil para uma
simulação reprodutível.

## `core.random.secure` {#core-random-secure}

`core.random.secure` extrai do CSPRNG do sistema operacional por meio das
operações aleatórias de VBC em tempo de execução (`RandomU64`, exposta via
`@intrinsic("random_u64")`, e `RandomFloat`). Tanto a interpretação Nível 0
quanto o AOT Nível 1 rebaixam esses sorteios por meio de uma única autoridade
verificada de CSPRNG do SO:

- **Linux** → syscall `getrandom(2)` direta tentando novamente em `EINTR` (sem libc).
- **macOS** → `getentropy(3)` por meio da `libSystem`.
- **Windows** → `BCryptGenRandom` (Nível 0) / `ProcessPrng` (AOT Nível 1).
- **Outros alvos** → abortamento do processo (sem fallback para PRNG semeado por relógio ou em espaço de usuário).

Sorteios de ponto flutuante extraem um `Float` IEEE 754 uniforme em `[0.0, 1.0)` a partir
dos 53 bits superiores de uma palavra criptográfica de 64 bits (`(bits >> 11) * 2^-53`), de modo que
cada valor diádico representável em `[0.0, 1.0)` é igualmente provável e o arredondamento
nunca produz `1.0`. Sorteios `RandomFloat` escalonados por intervalo validam limites
numéricos `Float`/`Int` (rejeitando operandos não numéricos com incompatibilidade de tipo) e
preservam a tipagem do registrador de ponto flutuante tanto no interpretador quanto na geração de código nativa.

Código de baixo nível de runtime e alocador que precisa de um sorteio falível
em fatia de bytes (como a semeadura de chave de codificação de ponteiros do heap em
`core.mem.init_encoding_keys`) chama
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
No Linux isso emite syscalls `getrandom(2)` diretas; no Windows chama
`BCryptGenRandom`; no macOS divide em blocos por meio de
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, que despacha
via `@intrinsic("sys_getentropy", buf, len)` tanto no Nível 0 quanto no AOT
Nível 1 (validando `0 <= len <= 256` e `buf` não nulo para `len > 0`). No
AOT Nível 1, `verum_sys_getentropy` usa entropia do SO baseada na tripla de destino
(`getentropy` + `__error` no Darwin, syscall inline `SYS_GETRANDOM` direta
tentando novamente `-EINTR` no Linux, `ProcessPrng` no Windows e `-ENOSYS` em
alvos não suportados) sem stub de preenchimento com zeros e sem libc fora das ABIs de SO documentadas.

Esses CSPRNGs de SO são ressemeados a partir de entropia de hardware (RDRAND em x86,
`arch_get_random_*` em ARM, aleatoriedade de PMU, interrupções físicas) e
atendem aos requisitos de gerador de bits aleatórios da `NIST SP 800-90B`.

### Quando você precisa de bytes aleatórios {#when-you-need-random-bytes}

Na maior parte do tempo, você não precisa — as APIs de alto nível cuidam disso:

- `X25519.generate_secret_key()` — usa o CSPRNG.
- `ml_kem_keygen(variant)` — usa o CSPRNG.
- `ml_dsa_sign(...)` — usa o CSPRNG para assinatura com proteção (hedged signing).

Quando você precisar de bytes aleatórios brutos diretamente (por exemplo, gerando um nonce
para um protocolo personalizado), use os auxiliares em `core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // forma de tamanho fixo
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // forma embutida (in-place) de tamanho dinâmico

let salt: List<Byte> = secure_random_bytes(16); // forma de conveniência com alocação
```

Todas as três são funções livres em `core.random.secure`. Use
`List.from_elem(value, n)` para construir uma lista de comprimento `n`, pois é o comprimento
que `fill_secure` preenche (ela lê `buf.len()`, de modo que uma lista criada com
`with_capacity` e comprimento zero voltaria vazia).

Use `fill_secure_array<N>` para uma chave ou nonce de tamanho fixo e informe seu
comprimento declarado como `N`. Use `fill_secure` para preencher uma lista existente ou
`secure_random_bytes(n)` para alocar uma nova `List<Byte>` de `n` bytes
aleatórios seguros. Uma falha ao extrair entropia do SO encerra o processo antes que
qualquer uma dessas funções possa retornar ao seu chamador. Geradores de chaves e
nonces, portanto, só publicam seu resultado após todos os sorteios necessários terem sucesso.

### O que NÃO usar {#what-not-to-use}

**Não** use `core.random.deterministic` nem qualquer outro PRNG em espaço de usuário para
fins criptográficos. Eles são determinísticos, reprodutíveis e
otimizados para velocidade — perfeitos para simulação e testes, fatais para
criptografia.

Regra prática: **se a saída for usada como chave, nonce, IV, sal ou
aleatoriedade de assinatura**, ela deve vir de `core.random.secure`
(ou `core.sys.common.random_bytes` para sorteios falíveis de baixo nível
de entropia do SO).

### A falha não é silenciosa {#failure-is-not-silent}

Uma solicitação de aleatoriedade segura ou tem sucesso ou o processo para.
Deliberadamente não há fallback de PRNG nem caminho de "melhor esforço": um
chamador pede aleatoriedade segura porque uma chave, nonce, sal ou token de sessão
depende dela, e uma resposta previsível é pior do que nenhuma resposta —
falha silenciosamente, passa em todos os testes e é encontrada por um atacante
em vez de por nós.

### Codificação de transmissão em bytecode e aritmética sem sinal verificada {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Envelope de transmissão escapado com `0xFF`.** `RandomU64` e `RandomFloat` codificam
  dentro do envelope de opcode estendido escapado com `0xFF` e prefixado por comprimento,
  e o decodificador rejeita bytes de operando excedentes dentro de um envelope. Opcodes RNG
  legados sem escape permanecem decodificáveis apenas para migração e são rejeitados
  antes da execução até serem recodificados.
- **Divisão e módulo sem sinal verificados.** Tanto no interpretador VBC quanto no
  rebaixamento AOT nativo, a divisão e o módulo de inteiros sem sinal (`UDivI` e
  `UModI`) verificam os tipos de operandos entre inteiros inline, inteiros encaixotados
  de 64 bits e inteiros de 128 bits. Misturar um inteiro sem sinal estreito de 64 bits com
  um operando de 128 bits faz extensão por zero do padrão de 64 bits (preservando o bit 63
  em vez de estender o sinal), operandos não inteiros levantam erro de incompatibilidade de
  tipo e um divisor zero levanta divisão por zero de forma limpa.

## `core.random.deterministic` {#core-random-deterministic}

Geradores reprodutíveis (PCG, XorShift128+, SplitMix64) e distribuições de
probabilidade (uniforme, normal, exponencial), além de utilitários de
embaralhamento e permutação. Escrito em Verum puro; uma `RandomKey` torna
um fluxo funcional e paralelizável.

## Veja também {#see-also}

- [`core.subtle`](/pt-br/docs/stdlib/subtle) — comparação em tempo constante e zeramento
- [`core.hash`](/pt-br/docs/stdlib/hash) — resumos, agrupados por garantia
