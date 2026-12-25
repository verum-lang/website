---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: Códigos de autenticação de mensagens com chave — família HMAC-SHA-2 e autenticador de uso único Poly1305.
status: unverified
locale: "pt-br"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/pt-br/docs/stdlib/mac"
---

# `core.mac` — códigos de autenticação de mensagens (com chave) {#core-mac-message-authentication-codes-keyed}

## O que é um MAC e por que precisamos de um? {#what-is-a-mac-and-why-do-we-need-one}

Um **Código de Autenticação de Mensagens** (*Message Authentication Code*, MAC) é uma tag de tamanho fixo calculada a partir de:

- uma **mensagem** (quaisquer bytes) e
- uma **chave secreta** (compartilhada entre remetente e destinatário).

A tag prova duas coisas para quem possui a mesma chave:

1. **Autenticidade** — a mensagem realmente veio de alguém que detém a chave.
2. **Integridade** — a mensagem não foi alterada em trânsito.

Sem um MAC, um invasor que consiga modificar bytes na rede pode forjar ou adulterar mensagens. TLS, QUIC, cookies HTTP, tokens de API, atualizações de software — todos dependem de MACs internamente.

### MAC vs. hash vs. assinatura {#mac-vs-hash-vs-signature}

Iniciantes frequentemente confundem esses conceitos. A diferença é importante:

| Esquema | Segredo? | Verificador público? | Uso |
|---|---|---|---|
| Hash (SHA-256) | Sem chave | Qualquer um pode calcular | Somas de verificação, identidade de arquivos |
| MAC (HMAC) | Segredo compartilhado | Apenas detentores da chave | Integridade de registros TLS, cookies |
| Assinatura (Ed25519) | Chave privada (assinante), chave pública (verificador) | Qualquer um com a chave pública | Assinaturas de certificados, assinatura de software |

Use um MAC quando **ambos** os lados compartilham um segredo. Use uma assinatura quando **apenas o assinante** deve ser capaz de produzir tags.

### Dois MACs incluídos aqui {#two-macs-ship-here}

A stdlib do Verum fornece dois MACs, cada um mais adequado para uma tarefa diferente:

- **[HMAC](#hmac)** — o hash com chave de uso geral. Construído sobre
  SHA-2. Funciona com qualquer tamanho de chave e qualquer tamanho de mensagem. Usado pelo
  HKDF do TLS 1.3, JWT HS256/384/512, assinatura de cookies, basicamente
  tudo.
- **[Poly1305](#poly1305)** — um autenticador de **uso único**.
  Extremamente rápido, mas a chave pode ser usada **exatamente uma vez**. Combine-o
  com uma cifra de fluxo (ChaCha20) para obter um AEAD completo. Usado
  internamente em `chacha20_poly1305`.

Se você não tiver certeza de qual escolher: use **HMAC-SHA-256**. Essa é a
resposta certa em 95% das vezes.

---

## HMAC {#hmac}

### Reutilizar uma chave entre mensagens {#reuse-a-key-across-messages}

Importe `core.mac.hmac.PreparedHmacSha256` quando várias mensagens utilizarem a mesma
chave. `PreparedHmacSha256.new(key)` absorve uma única vez os preenchimentos (*pads*) interno e externo com chave.
Cada chamada a `mac(data)` toma emprestado esse estado e retorna uma nova tag de 32 bytes.
Trate o estado preparado como material de chave secreta. O PBKDF2-HMAC-SHA-256 utiliza
essa operação em rodadas sucessivas.

O teste de resposta conhecida em VBC verifica tags para mensagens distintas sob uma mesma chave,
uma chave mais longa que o bloco SHA-256 e um resultado PBKDF2 multibloco.
A execução nativa exige validação separada para seu tratamento de arrays.
[Programa Verum de resposta conhecida](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Armazenamento nativo de arrays](/pt-br/docs/architecture/codegen#storage-of-array-call-results).

### O que é HMAC? {#what-is-hmac}

O HMAC, definido na [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
é uma construção que transforma qualquer função de hash (SHA-256, SHA-384,
SHA-512, ...) em um MAC. É o padrão de fato da indústria para
autenticar mensagens com uma chave compartilhada.

O algoritmo (para intuição):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

em que `H` é o hash subjacente. O hashing duplo com preenchimentos XOR
distintos neutraliza ataques de extensão de comprimento que, de outra forma,
quebrariam uma construção ingênua `H(key || message)`.

### API {#api}

O módulo `core.mac` do Verum fornece três tipos HMAC em streaming (um
por variante SHA-2) além de três funções auxiliares de disparo único:

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Streaming — para mensagens grandes {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize retorna [Byte; 48]
// HmacSha512 — finalize retorna [Byte; 64]
```

#### Disparo único — conveniência para mensagens pequenas {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Início rápido — assinando um cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// carregado dos segredos, NÃO fixado no código
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` não faz parte do vocabulário Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, NÃO `==`. Veja a seção "Considerações de segurança" abaixo.
    constant_time_eq(&expected, tag)
}
```

### Streaming — para mensagens grandes {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Qual variante de HMAC? {#which-hmac-variant}

| Você está implementando... | Use |
|---|---|
| Handshake TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Handshake TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT com HS256 | HMAC-SHA-256 |
| JWT com HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Token de API genérico | HMAC-SHA-256 (menor tag ainda adequada) |
| Protocolo personalizado, margem para o futuro | HMAC-SHA-512 (margem de segurança de longo prazo) |

### Algoritmo — para profissionais {#algorithm-for-professionals}

RFC 2104 §2. Dado o tamanho de bloco `B` (dependente do hash: 64 para SHA-256,
128 para SHA-384/512) e o tamanho de saída `L`:

```
1. If len(key) > B:   key' = H(key)         # faz o pré-hash da chave
   else if len(key) < B:  key' = key || 0x00...0   # preenche com zeros até B
   else:                 key' = key

2. ipad = 0x36...0x36 (B bytes)
   opad = 0x5C...0x5C (B bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` do Verum pré-computa `(key' XOR ipad)` e
pré-inicializa o estado interno do hash no momento da construção, de modo que chamadas a `update`
alimentam diretamente a compressão interna — zero trabalho extra
por byte em comparação ao SHA-256 puro.

### Vetores de teste — RFC 4231 {#test-vectors-rfc-4231}

Todas as três variantes passam em todos os vetores da
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Verificação pontual:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Considerações de segurança {#security-considerations}

- **Comparação em tempo constante obrigatória.** Comparar tags com `==`
  abre um canal lateral de temporização (*timing side-channel*) — o invasor pode determinar a tag
  byte a byte medindo o tempo de resposta. Sempre use
  [`constant_time_eq`](/pt-br/docs/stdlib/subtle).

- **Comprimento da chave.** A RFC 2104 recomenda chaves ≥ L (tamanho da saída) bytes.
  Chaves mais curtas funcionam, mas reduzem a margem contra força bruta. Chaves maiores que
  B (tamanho do bloco) sofrem pré-hash para L bytes.

- **HMAC vs. `hash(key || msg)`.** O segundo é quebrado para
  hashes Merkle-Damgård (SHA-2) devido à extensão de comprimento.
  Nunca implemente um MAC manualmente. Use HMAC.

- **Hash em tempo constante por baixo.** Todas as três variantes SHA-2 são
  nativamente em tempo constante (sem desvios condicionais sobre os bytes de entrada). Assim, o HMAC
  herda essa propriedade.

- **Agilidade de algoritmo.** Protocolos a jusante (TLS 1.3, JWT, etc.)
  negociam a variante de HMAC em tempo de execução. Seu código deve aceitar
  qualquer variante que corresponda à suíte de cifras negociada.

### Erros comuns {#common-mistakes}

1. **Usar HMAC em dados não confiáveis sem verificar antes.** Se o
   analisador do payload falhar em entrada malformada, a verificação da tag nunca
   é executada. Sempre siga a ordem: analisar comprimento → verificar tag → analisar corpo.

2. **Reutilizar uma chave entre protocolos.** Chaves HMAC devem ter
   *separação de domínio*: uma chave por protocolo, derivada via HKDF a partir de uma
   chave mestra se necessário.

3. **Truncar a tag.** Alguns protocolos truncam HMAC-SHA-256 para
   16 bytes ("HMAC-SHA-256-128"). Isso reduz o nível de segurança
   de 128 bits para 64 bits (limite do aniversário). Não trunque a menos que
   uma especificação exija explicitamente (TLS 1.3 para JWT JWS é aceitável; seu
   protocolo ad-hoc não é).

---

## Poly1305 {#poly1305}

### O que é Poly1305? {#what-is-poly1305}

O Poly1305, definido na [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
é um **autenticador de uso único de Wegman-Carter**. Ele produz uma tag de 16 bytes
a partir de uma chave de 32 bytes e uma mensagem de comprimento arbitrário, e é:

- **Muito rápido** — ~10× mais rápido que HMAC-SHA-256 em software.
- **Uso único** — a chave deve ser usada **exatamente uma vez**. Nunca mais. Reutilizar
  uma chave permite ao invasor recuperá-la a partir de duas tags.

A restrição de "uso único" parece assustadora, mas é fácil de satisfazer: combine o
Poly1305 com uma cifra de fluxo que derive uma chave nova a partir de um par
(chave, nonce) a cada mensagem. É exatamente isso que o AEAD
ChaCha20-Poly1305 faz — a chave do Poly1305 consiste nos primeiros 32
bytes de `ChaCha20(key, counter=0, nonce)`.

### Quando usar Poly1305 diretamente {#when-to-use-poly1305-directly}

Praticamente nunca. Em vez disso, use o [`chacha20_poly1305`
AEAD](/pt-br/docs/stdlib/security/aead) — ele cuida da
derivação de chave por mensagem para você e combina autenticação com
criptografia.

O tipo `Poly1305` é exposto publicamente porque:

- Você pode estar implementando um **AEAD personalizado** que usa Poly1305
  de forma diferente (por exemplo, a camada interna de um esquema de autenticação
  aninhado ou um módulo para pesquisa acadêmica).
- Você pode estar integrando um protocolo (por exemplo, os campos `mac1` /
  `mac2` do WireGuard) que usa Poly1305 diretamente com uma chave transiente.

Se nenhum desses casos se aplicar: recorra a `chacha20_poly1305` ou HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// Disparo único
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Exemplo rápido {#quick-example}

```verum
// ⚠ NÃO use a mesma chave duas vezes com Poly1305!
// Uso real: derive `poly_key` via ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... destinatário recalcula a mesma tag e compara com constant_time_eq ...
```

### Algoritmo — para profissionais {#algorithm-for-professionals-1}

RFC 8439 §2.5. Operando no corpo primo GF(2^130 − 5):

```
1. Divida a chave de 32 bytes em r (16 B inferiores) e s (16 B superiores).
2. Aplique clamp em r: zere os 4 bits superiores dos bytes 3,7,11,15 e os 2 bits inferiores de 4,8,12.
3. Acumulador a = 0.
4. Para cada bloco m de 16 bytes da entrada (último bloco preenchido com zeros e
   um 0x01 final posicionado após o último byte de conteúdo):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serializada em little-endian)
```

O termo `2^128` no passo 4 é o bit implícito "1" anexado a cada
bloco completo; blocos finais curtos recebem o bit posicionado explicitamente dentro
do bloco preenchido.

A implementação de referência do Verum armazena `a` como cinco membros de 26 bits em `UInt32`, realiza a
multiplicação com redução preguiçosa (*lazy reduction*) escolar em intermediários `UInt64`
e propaga o *carry* uma vez por bloco. A redução final
usa uma subtração condicional em tempo constante por meio de uma máscara de *carry*
(sem desvios dependentes de segredo).

`@cfg(feature = "crypto-accel")` substitui a multiplicação interna por
variantes vetorizadas AVX2 / NEON usando redução preguiçosa — vazão típica
de 2–4 GiB/s contra ~100 MiB/s na implementação de referência.

### Justificativa do clamping {#clamping-rationale}

O clamping de `r` (mascarar certos bits para 0) é o que torna o Poly1305
seguro para uso único no sentido da teoria da informação. O clamp garante que
a distribuição de `r * (a + m + 2^128) mod p` sobre valores de `r`
uniformemente aleatórios após o clamp seja quase uniforme — aplicando-se o limite padrão
de hash universal de Wegman-Carter.

Ignorar ou modificar o clamp **destrói o argumento de segurança**.
`Poly1305.new` aplica o clamp automaticamente — não tente contorná-lo.

### Considerações de segurança {#security-considerations-1}

- **Chave de uso único, sem exceções.** Reutilizar o mesmo par `(r, s)` com
  duas mensagens diferentes permite ao invasor recuperar `r` e forjar
  tags arbitrárias. A construção AEAD existe especificamente para
  evitar isso, derivando uma chave nova por nonce.

- **O comprimento da tag é de 16 bytes.** Não trunque. Uma tag de 128 bits é a
  saída padrão do Poly1305; tags mais curtas reduzem a segurança abaixo do
  limiar aceitável.

- **Verificação em tempo constante.** Mesma regra do HMAC — compare tags
  com [`constant_time_eq`](/pt-br/docs/stdlib/subtle), não com `==`.

- **Poly1305 não é um hash.** A chave `(r, s)` é parte integrante da
  segurança; Poly1305 sem chave não tem significado.

### Vetores de teste — RFC 8439 {#test-vectors-rfc-8439}

Verificação pontual (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = já embutido no teste; chave completa de 32 bytes:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Estrutura de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Módulos relacionados {#related-modules}

- [`core.hash.crypto`](/pt-br/docs/stdlib/hash) — a primitiva SHA-2
  sobre a qual o HMAC é construído.
- [`core.security.kdf.hkdf`](/pt-br/docs/stdlib/security/kdf) — usa HMAC
  como sua PRF subjacente.
- [`core.security.aead`](/pt-br/docs/stdlib/security/aead) — o AEAD
  ChaCha20-Poly1305, que é a forma como o Poly1305 é de fato usado em
  TLS / QUIC.
- [`core.subtle.constant_time`](/pt-br/docs/stdlib/subtle) —
  comparação de tags em tempo constante (obrigatória).

## Referências {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message
  Authentication" (1996) — a prova de segurança do HMAC.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
