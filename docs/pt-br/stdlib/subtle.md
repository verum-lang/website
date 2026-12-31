---
sidebar_position: 8
title: "subtle — operações em tempo constante, zeragem"
description: "Operações definidas pelo que a máquina NÃO deve fazer — revelar temporização ou elidir uma limpeza de memória."
status: partial
status_detail: "core-tests/subtle/constant_time é estável no interpretador, e core-tests/subtle/zeroize e core-tests/security/util/constant_time possuem cobertura parcial no interpretador (com preservação de memset volátil garantida no nível de geração de código); core-tests/security/util/zeroize permanece não verificado e a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/pt-br/docs/stdlib/subtle"
---

# `core.subtle` — operações definidas pelo que NÃO deve acontecer {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5 (`byte-primitive`) — Comparação consciente de canais laterais e apagamento volátil de memória**

Código comum é especificado pelo valor que computa. As primitivas em
`core.subtle` são especificadas pelo que **não** deve acontecer enquanto o
computam — razão pela qual reescritas ingênuas passam nos testes unitários
enquanto vazam segredos em produção.

- `core.subtle.constant_time` — igualdade de fatias de bytes, igualdade de
  `Text` UTF-8 e comparação de três vias de fatias de bytes estruturadas com
  mascaramento de bits sem desvios em vez de `==` com curto-circuito.
- `core.subtle.zeroize` — limpezas voláteis de memória (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) que sobrevivem à eliminação de
  escrita morta em todos os níveis de otimização.

A aleatoriedade vive em [`core.random`](/pt-br/docs/stdlib/random), onde a
escolha entre um CSPRNG (`core.random.secure`) e um gerador
reproduzível (`core.random.deterministic`) é explícita na linha `mount`.

## Escolhendo uma primitiva segura contra canais laterais {#choosing-a-subtle-primitive}

| Necessidade | Alternativa ingênua que falha | O que usar |
|---|---|---|
| Comparar uma tag ou chave secreta com bytes não confiáveis | `==` (encerra no primeiro byte diferente) | [`constant_time_eq`](#constant-time-equality) |
| Comparar strings UTF-8 secretas (digests hexadecimais, tokens bearer, MACs base64) | `==` em `Text` (curto-circuita no primeiro byte diferente) | [`constant_time_eq_text`](#constant-time-equality) |
| Comparar inteiros grandes ou arrays de bytes secretos de tamanho fixo | Laço lexicográfico `<` / `==` | [`constant_time_compare`](#constant-time-equality) |
| Apagar fatias ou buffers de bytes secretos antes do descarte | Atribuição simples ou `memset` não volátil (removido por DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Apagar buffers `Text` UTF-8 secretos antes do descarte | Reatribuir ou deixar `Text` ser descartado sem limpeza | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Verificar uma tag de autenticação HMAC ou Poly1305 com chave | Calcular a tag e conferir com `==` | [`core.mac`](/pt-br/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` delegam para `constant_time_eq`) |

## Início rápido {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Igualdade em tempo constante {#constant-time-equality}

### Por que o `==` comum falha {#why-ordinary-fails}

Comparar duas fatias de bytes com `==` sofre curto-circuito na primeira
diferença. O tempo de execução escala com o comprimento do prefixo
correspondente, permitindo que um atacante que envia sondagens repetidas
recupere uma tag MAC secreta ou um token byte a byte.

### Implementação sem desvios no nível do código-fonte {#source-level-branchless-implementation}

`core.subtle.constant_time` evita desvios dependentes de segredos e
consultas à memória indexadas por segredos no nível do código-fonte Verum:

- `constant_time_eq(a, b)` verifica primeiro os comprimentos públicos e depois
  percorre todos os bytes acumulando `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`,
  testando `diff == 0` uma única vez após o laço.
- `constant_time_eq_text(a, b)` delega diretamente para
  `constant_time_eq(a.as_bytes(), b.as_bytes())` sobre as fatias de bytes
  UTF-8 subjacentes para que comparações de strings secretas compartilhem o
  mesmo acumulador sem desvios.
- `constant_time_compare(a, b)` itera sobre todos os bytes de fatias de mesmo
  comprimento e usa a máscara de zero sem desvios
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  para que a primeira diferença de byte diferente de zero seja travada sem
  desvios dentro do laço; apenas o valor de retorno público final (`-1`, `0` ou
  `1`) é classificado ao final.

### Superfície da API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Função | Retorno | Comportamento em comprimentos desiguais |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Retorna `false` imediatamente; o comprimento é tratado como público |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Retorna `false` imediatamente; o comprimento em bytes UTF-8 é tratado como público |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Compara comprimentos imediatamente (`-1` se `a.len() < b.len()`, `1` caso contrário) |

:::warning{title="Fronteira atual de geração de código para @verify(constant_time)"}
Todas as três funções carregam `@verify(constant_time)` no código-fonte para
documentar a intenção e utilizam algoritmos de máscara de bits em Verum puro que
evitam desvios dependentes de segredos no nível do código-fonte. **A verificação
automática pelo compilador/gerador de código do rebaixamento em tempo constante
para máquina ainda não é imposta**: passos de otimização do LLVM não são
atualmente bloqueados ou auditados automaticamente por `@verify(constant_time)`
para provar que nenhuma instrução alvo introduza um desvio dependente de segredo.
Onde garantias de temporização em nível de hardware forem críticas, inspecione o
assembly alvo gerado para a sua plataforma e nível de otimização.
:::

### Quando usar {#when-to-use}

Use sempre `constant_time_eq` (para fatias de bytes) ou
`constant_time_eq_text` (para valores `Text` UTF-8) em vez de `==` ao comparar:

- Tags de autenticação HMAC, Poly1305 ou BLAKE3 com chave (bytes brutos, hex ou base64).
- Hashes de senha, tokens bearer, chaves de API e identificadores de sessão.
- Impressões digitais de certificados e componentes de bytes de assinaturas.

A decifragem AEAD de alto nível (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) já chama `constant_time_eq`
internamente. Se os próprios comprimentos forem secretos, preencha ambas as
entradas até um comprimento fixo comum antes de comparar.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeragem — limpando segredos da memória {#zeroise-clearing-secrets-from-memory}

### Por que a zeragem comum falha {#why-plain-zeroing-fails}

Escrever zeros em um buffer logo antes de ele sair de escopo é uma escrita
morta (dead store): passos de otimização (`DeadStoreElimination`, `MemCpyOpt`)
podem elidir completamente armazenamentos não voláteis, deixando chaves ou texto
plano na memória do processo, na área de troca (swap) ou em despejos de falha.

### Superfície da API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` roteia pela intrínseca VBC `secure_zero`, que é
rebaixada para um `memset` volátil do LLVM
(`llvm.memset.p0.i64(..., i1 true)`). Como a escrita é volátil,
passos de otimização de `-O0` até `-O3` e LTO preservam a sobrescrita.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Zera uma fatia de bytes via memset volátil. Fatias vazias são no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Substitui cada byte em `text` por NUL preservando o comprimento em bytes.
/// Armazenamento próprio é limpo com escritas voláteis; armazenamento apoiado em
/// literal ou compartilhado é substituído por um novo buffer preenchido com zeros.
public fn secure_zero_text(text: &mut Text);

/// Zera `n` bytes em `ptr` via memset volátil.
/// Segurança: `ptr` deve ser não nulo e apontar para uma região gravável e
/// acessada exclusivamente de pelo menos `n` bytes.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Exemplo rápido — limpando material de chave efêmero {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Invariantes e armadilhas {#invariants-and-pitfalls}

- **Não desaloca armazenamento.** `secure_zero` sobrescreve bytes no local
  sem liberar o contêiner. Descarte ou desaloque após a limpeza.
- **Cobre apenas o buffer fornecido.** Quaisquer cópias clonadas anteriormente
  mantêm seus bytes originais; evite clones acidentais de buffers secretos.
- **Acesso exclusivo obrigatório.** A limpeza de fatia impõe acesso mutável
  exclusivo; `secure_zero_bytes` exige que o chamador garanta validade e
  exclusividade para `n` bytes.
- **Segredos de vida curta e limpeza em erro.** Carregue material de chave apenas
  pelo escopo mínimo necessário e limpe ao longo dos caminhos de erro tanto
  quanto nos retornos normais. Evite imprimir buffers secretos em logs ou diagnósticos.

## Organização de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/subtle/mod.vr` | Módulo agregador exportando `constant_time` e `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` e `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` e `secure_zero_bytes` |

## Veja também {#see-also}

- [`core.mac`](/pt-br/docs/stdlib/mac) — geração de tags HMAC e Poly1305 (pareie a verificação com `constant_time_eq`)
- [`core.security.aead`](/pt-br/docs/stdlib/security/aead) — criptografia autenticada usando `constant_time_eq` internamente
- [`core.security.spiffe`](/pt-br/docs/stdlib/security/spiffe) — credenciais de identidade de carga de trabalho limpas com `secure_zero`
- [`core.random`](/pt-br/docs/stdlib/random) — CSPRNG `core.random.secure` e `core.random.deterministic`
