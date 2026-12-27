---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: Primitivas de cifra de bloco (AES) e cifra de fluxo (ChaCha20). Usadas internamente pelas construções AEAD; raramente usadas diretamente.
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementações de AES-128/256 e ChaCha20 em Verum puro. As suítes de conformidade permanecem não verificadas no inventário; vetores de bloco único do AES FIPS 197 passam no interpretador e em AOT, e ChaCha20 passa no interpretador."
locale: "pt-br"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/pt-br/docs/stdlib/security/cipher"
---

# `core.security.cipher` — cifras simétricas {#core-security-cipher-symmetric-ciphers}

**Ring 1.5 (`byte-primitive`) — Cifra de bloco AES-128/256 e cifra de fluxo ChaCha20 em Verum puro**

## Início rápido {#quick-start}

Cifre e decifre um único bloco de 16 bytes usando o vetor de teste do Apêndice B da NIST FIPS 197 (para dados de aplicação, prefira [`core.security.aead`](/pt-br/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Chave e bloco de texto simples do Apêndice B da NIST FIPS 197
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // O texto cifrado do Apêndice B da FIPS 197 começa com 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Duas cifras, ambas usadas por meio de AEAD {#two-ciphers-both-used-through-aead}

O Verum fornece duas cifras simétricas, cada uma de uma *família* diferente:

- **AES** — uma *cifra de bloco*. Cifra ou decifra um bloco de tamanho
  fixo (16 bytes) por vez. Cifras de bloco só se tornam esquemas de
  cifragem úteis quando encapsuladas em um *modo* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — uma *cifra de fluxo*. Produz um fluxo de chave (keystream)
  que você combina via XOR com o texto plano. Cifra naturalmente qualquer
  comprimento; sem blocos, sem preenchimento (padding).

Em código Verum de produção, você quase nunca usará essas cifras
diretamente — você usará a camada [`aead`](/pt-br/docs/stdlib/security/aead),
que combina cada cifra com um autenticador e produz a API completa de
selagem/abertura de que o TLS 1.3 e o QUIC precisam.

Este módulo existe porque:

1. As construções AEAD precisam de um núcleo de cifra limpo, isolado e
   auditável. Separar a cifra da autenticação torna a trilha de
   auditoria mais limpa.
2. Alguns protocolos usam legitimamente cifras brutas — por exemplo, a
   **proteção de cabeçalho** do QUIC usa AES de bloco único (sem modo)
   para mascarar números de pacote. Isso se apoia diretamente em
   `aes.vr`, contornando a camada AEAD.
3. Raramente, uma aplicação precisa de uso personalizado de XOR com
   keystream (por exemplo, protocolos baseados em fluxo customizados).

Se você deseja cifrar dados de aplicação, **pule esta página e use
[`aead`](/pt-br/docs/stdlib/security/aead).**

## Qual cifra está por baixo? {#which-cipher-underneath}

A escolha aparece principalmente na camada AEAD:

| AEAD | Cifra subjacente | Comportamento em tempo constante por software |
|---|---|---|
| AES-128-GCM | AES-128 | Referência em Verum puro baseada em tabela (consulte [Canais laterais](#side-channels)) |
| AES-256-GCM | AES-256 | Referência em Verum puro baseada em tabela (chave de 256 bits) |
| ChaCha20-Poly1305 | ChaCha20 | Naturalmente em tempo constante em software puro (apenas ARX, sem consultas em tabela) |

Orientação de escolha:

- Prefira **ChaCha20-Poly1305** quando precisar de comportamento
  previsível em tempo constante em software puro ou ao implantar em
  hardwares variados.
- Use **AES-128-GCM** ou **AES-256-GCM** quando a compatibilidade de
  protocolo exigir AES-GCM (por exemplo, suítes TLS 1.3 / QUIC) ou
  quando houver exigência de margem de chave de 256 bits.

---

## AES — `core.security.cipher.aes` {#aes}

### O que é AES? {#what-is-aes}

AES (Advanced Encryption Standard) é a cifra simétrica mais amplamente
implantada do mundo. NIST FIPS 197, 2001. Tamanho de bloco de 128 bits,
tamanhos de chave de 128/192/256 bits. O Verum suporta 128 e 256 — o
AES-192 é intencionalmente omitido porque nenhum protocolo moderno o
negocia.

O AES por si só não é um esquema de cifragem — é uma permutação
pseudoaleatória (PRP). Você entrega a ele um bloco de 16 bytes + uma
chave, e ele devolve um bloco transformado de 16 bytes. Para cifrar dados
mais longos você o combina com um **modo de operação** — CTR/GCM para
AEAD, CBC para interoperabilidade legada, ECB de bloco único apenas para
usos especializados raros (proteção de cabeçalho do QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Constantes fixas
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — número de rodadas
    AES128_NK,                   // 4  — comprimento da chave em palavras u32
    AES128_RK_WORDS,             // 44 — total de palavras u32 das chaves de rodada

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Chaves tipadas e estado das chaves de rodada
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operações
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Conceitos — chaves de rodada, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

O AES processa cada bloco de 16 bytes por meio de:

1. Uma **adição inicial de chave** (XOR do bloco com a chave de rodada 0).
2. Um número de **rodadas completas** (9 para AES-128, 13 para AES-256),
   cada uma consistindo em:
   - **SubBytes** — substitui cada byte pela S-box fixa de 256 entradas.
   - **ShiftRows** — rotaciona as posições dos bytes na matriz de estado.
   - **MixColumns** — multiplica cada coluna por um polinômio fixo em
     GF(2^8). Difunde cada byte por toda a coluna.
   - **AddRoundKey** — XOR com a próxima chave de rodada.
3. Uma **rodada final** idêntica à rodada completa, mas sem MixColumns.

A sequência de chaves de rodada (44 `UInt32` para AES-128, 60 para
AES-256) é expandida uma vez a partir da chave da cifra via
`RoundKeys128.expand` ou `RoundKeys256.expand`. Armazená-las permite que
as operações de bloco evitem rederivar em cada bloco.

### Exemplo rápido — cifrar um bloco {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Apêndice C.1 — o vetor de teste canônico do AES-128.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Decifragem de bloco único (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` e `aes256_decrypt_block` implementam a cifra
inversa da FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` →
`InvMixColumns`) percorrendo o **mesmo** cronograma expandido
`RoundKeys128` / `RoundKeys256` em ordem inversa de rodadas, de modo que
os chamadores não precisam de um cronograma separado de chaves de
decifragem.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Modos AEAD modernos, como o AES-GCM, são baseados em modo contador e
invocam apenas `aes128_encrypt_block` / `aes256_encrypt_block` tanto para
cifragem quanto para decifragem. As funções de bloco inverso existem para
chamadores que interoperam com protocolos em modo de bloco; para dados de
aplicação, prefira sempre [`core.security.aead`](/pt-br/docs/stdlib/security/aead).

### Por que não há AES-192? {#why-no-aes-192}

O AES-192 oferece segurança entre o AES-128 e o AES-256 ao custo de um
tamanho de chave inconveniente (24 bytes) que é raro em protocolos. O
TLS 1.3 não negocia AES-192 e o QUIC não o negocia. Excluí-lo mantém a
superfície de auditoria menor.

### Aprofundamento no algoritmo — para especialistas {#algorithm-deep-dive-for-professionals}

#### Expansão de chave (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Para AES-128 (Nk = 4, Nr = 10, total `Nk × (Nr+1) = 44` palavras u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Para AES-256 (Nk = 8, Nr = 14, total `4 * 15 = 60` palavras) o laço
também faz `if i mod Nk == 4: temp = SubWord(temp)` para corresponder à
especificação — esse SubWord extra a cada 4 palavras compensa o
cronograma de chave mais longo.

`RoundKeys128.expand` e `RoundKeys256.expand` do Verum são traduções
diretas.

#### Função de rodada (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

A rodada direta lê os 16 bytes de estado pela S-box direta de 256 bytes
(`SBOX`), mapeia diretamente os índices de coluna do ShiftRows, aplica
MixColumns e faz XOR com a chave de rodada.

**MixColumns** multiplica cada coluna por `{03}x^3 + {01}x^2 + {01}x + {02}`
em GF(2^8). O auxiliar `xtime` implementa a multiplicação por `{02}`
(deslocamento à esquerda com polinômio de redução `{1b}`); `xtime(x) ^ x`
resulta em `{03}x`. A rodada inversa usa `INV_SBOX` e compõe `xtime` para
formar os multiplicadores de GF(2^8) `{09}`, `{0b}`, `{0d}`, `{0e}` para
`InvMixColumns`.

#### Aritmética de corpo {#field-arithmetic}

Os elementos de GF(2^8) são representados como `Byte` (inteiro de 8 bits
sem sinal). O polinômio de redução do AES é `x^8 + x^4 + x^3 + x + 1`
(= `0x11b` como valor de 9 bits). `xtime` desloca 1 bit à esquerda, aplica
máscara para 8 bits, testa o bit mais alto (`b & 0x80`) e aplica XOR
condicionalmente com `0x1B` quando definido.

### Canais laterais {#side-channels}

`core/security/cipher/aes.vr` fornece a implementação de referência em
Verum puro usando tabelas de consulta de 256 bytes (`SBOX` e `INV_SBOX`)
e um desvio dependente de dados em `xtime`. **Consultas em uma S-box de
256 bytes são suscetíveis a temporização de cache em hardware
compartilhado** — um atacante colocalizado na mesma CPU física pode
observar acessos a linhas de cache e recuperar bytes da chave
estatisticamente. A substituição por instruções de hardware AES-NI /
ARMv8 Crypto Extension não faz parte do módulo de referência em Verum
puro.

Quando a execução em tempo constante por software for necessária em
hardware compartilhado ou não confiável sem instruções de hardware AES,
prefira **ChaCha20** (via
[`core.security.aead.chacha20_poly1305`](/pt-br/docs/stdlib/security/aead#chacha20-poly1305)),
que usa apenas operações ARX em tempo constante.

### Vetores de teste — FIPS 197 Apêndice C {#test-vectors-fips-197-appendix-c}

Os vetores de ida e volta de cifragem/decifragem de bloco único AES-128
(FIPS 197 Apêndice C.1) e AES-256 (Apêndice C.3) correspondem às saídas
publicadas da FIPS 197 tanto na execução no interpretador quanto em AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### O que é ChaCha20? {#what-is-chacha20}

ChaCha20 é uma cifra de fluxo criada por Daniel J. Bernstein, padronizada
na [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439).
Principais características:

- Chave de 256 bits, nonce de 96 bits (variante IETF), contador de 32 bits.
- Produz um bloco de keystream de 64 bytes por (chave, contador, nonce).
- Cifragem = texto plano XOR keystream. A decifragem é idêntica.
- **Naturalmente em tempo constante em software.** Sem tabelas, sem
  desvios dependentes de dados. Apenas ADD / XOR / ROT em palavras de
  32 bits.

Escolha preferida para:

- Plataformas sem hardware AES (móveis, embarcados, CPUs mais antigas).
- Situações em que a execução previsível em tempo constante por software
  importa.
- Suíte de cifras `TLS_CHACHA20_POLY1305_SHA256` do TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Exemplo rápido — keystream bruto {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Exemplo rápido — cifrar e decifrar uma mensagem {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 conforme RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // A decifragem é idêntica — XOR é o seu próprio inverso
    xor_stream(key, nonce, ct.as_slice())
}
```

### Valor inicial do contador {#counter-starting-value}

- O contador **0** é reservado para derivar a chave Poly1305 de uso
  único na AEAD ChaCha20-Poly1305.
- O contador **1** é onde começa a cifragem do corpo.

Se você estiver usando ChaCha20 bruto fora da AEAD, comece em
`counter = 0` se precisar do keystream completo; comece em `counter = 1`
se estiver seguindo as convenções da RFC 8439 para interoperabilidade.

### Algoritmo — para especialistas {#algorithm-for-professionals}

#### A matriz de estado (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

O ChaCha20 opera sobre uma matriz 4×4 de `UInt32`:

```
linha 0: c   c   c   c       constantes "expand 32-byte k" em little-endian
linha 1: k0  k1  k2  k3      palavras da chave 0..4
linha 2: k4  k5  k6  k7      palavras da chave 4..8
linha 3: n0  n1  n2  n3      n0 = contador, n1..n3 = nonce
```

#### Quarto de rodada (quarter-round) {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Uma rodada dupla aplica o quarto de rodada a:

- Quatro quartetos de coluna: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Quatro quartetos diagonais: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Total de 20 rodadas (= 10 de coluna + 10 diagonais). Após as rodadas,
soma-se o estado inicial de volta (adição de 32 bits com wrap) e
serializa-se em little-endian → 64 bytes.

#### Evolução do contador e do nonce {#counter-and-nonce-evolution}

Por bloco, `counter` incrementa em 1 (com wrap; chamadores como TLS e
QUIC impõem o máximo de 2^32 × 64 bytes de texto plano por nonce para que
o contador nunca dê a volta sob o mesmo par chave/nonce). O nonce
permanece fixo durante toda a mensagem.

### Perfil de canais laterais do ChaCha20 {#chacha20-side-channel-profile}

O ChaCha20 é nativamente em tempo constante por software — sem consultas
em tabela, sem desvios sobre segredos. `core/security/cipher/chacha20.vr`
implementa as rodadas puramente com adição com wrap de 32 bits, XOR e
rotação de bits, preservando a execução em tempo constante em Verum puro
sem hardware especial.

### Vetores de teste — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, crescente)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Organização de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/cipher/aes.vr` | Núcleo de cifragem e decifragem de bloco AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Bloco ChaCha20 + fluxo XOR |

## Módulos relacionados {#related-modules}

- [`core.security.aead.aes_gcm`](/pt-br/docs/stdlib/security/aead#aes-gcm)
  — AES em modo GCM, com autenticação.
- [`core.security.aead.chacha20_poly1305`](/pt-br/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 combinado com Poly1305.
- [`core.mac.poly1305`](/pt-br/docs/stdlib/mac#poly1305)
  — o autenticador de uso único combinado com ChaCha20 na AEAD.

## Referências {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — Especificação do ChaCha20
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — o livro de projeto do AES.
