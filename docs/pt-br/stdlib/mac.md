---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: Códigos de autenticação de mensagens com chave — HMAC-SHA-{256, 384, 512, 1} e autenticador de uso único Poly1305.
status: partial
status_detail: "Implementações de HMAC e Poly1305 em Verum puro. As suítes de conformidade no interpretador em core-tests/mac/hmac e core-tests/mac/poly1305 verificam RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), paridade de streaming em partes, pré-hashing de chaves longas e verificações positivas/negativas de verify em tempo constante; a paridade nativa AOT requer validação separada."
locale: "pt-br"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/pt-br/docs/stdlib/mac"
---

# `core.mac` — códigos de autenticação de mensagens (com chave) {#core-mac-message-authentication-codes-keyed}

**Ring 1.5 (`byte-primitive`) — Códigos de autenticação de mensagens com chave em Verum puro**

Um **Código de Autenticação de Mensagens (MAC)** calcula uma tag de tamanho fixo a partir de uma
chave secreta compartilhada e uma mensagem, provando tanto **autenticidade** (criada
por um detentor da chave) quanto **integridade** (não modificada em trânsito).

| Primitiva | Segredo? | Verificador público? | Uso típico |
|---|---|---|---|
| Hash (`core.hash.crypto`) | Nenhum | Qualquer pessoa | Identidade de conteúdo, compromissos |
| MAC (`core.mac`) | Chave compartilhada | Apenas detentores da chave | Cookies, tokens de API, HKDF/PBKDF2, tags AEAD |
| Assinatura (`core.security.ecc`, `core.security.sig`) | Chave privada de assinatura | Qualquer pessoa com a chave pública | Certificados, assinatura de lançamentos, JWT RS/EdDSA |

Duas famílias de MAC são fornecidas em `core.mac`:

- **[HMAC](#hmac)** (`core.mac.hmac`) — hash com chave de uso geral sobre
  SHA-256, SHA-384, SHA-512 e o legado SHA-1. Funciona com qualquer comprimento
  de chave e é reutilizável entre mensagens. Escolha **HMAC-SHA-256** por padrão.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — autenticador rápido de 16 bytes
  **de uso único** empregado dentro do `ChaCha20Poly1305`. Uma chave Poly1305
  nunca deve autenticar mais de uma mensagem.

## Escolhendo uma primitiva MAC {#choosing-a-mac-primitive}

| Necessidade | API | Tamanho da tag | Disciplina de chave |
|---|---|---|---|
| Autenticação de mensagens de uso geral (cookies, webhooks, tokens de API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` bytes | Chave compartilhada reutilizável de qualquer comprimento (escolha padrão) |
| Assinatura/verificação em alta frequência sob uma única chave de longa duração | `PreparedHmacSha256` | `32` bytes | Pré-absorve os blocos de preenchimento interno/externo uma única vez; trate o valor como material secreto |
| MAC de saída larga ou interoperabilidade com TLS 1.3 / JWT HS384 e HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` bytes | Chave compartilhada reutilizável; o tamanho de bloco do SHA-512 é `128` bytes |
| Compatibilidade com protocolos legados (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` bytes | Apenas para interoperabilidade de protocolo legado; prefira `hmac_sha256` em novos protocolos |
| AEAD personalizado ou autenticador garantidamente de uso único | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` bytes | Chave de 32 bytes **estritamente de uso único** — reutilizar uma chave quebra a autenticidade |
| Confidencialidade e integridade juntas (criptografia autenticada) | [`core.security.aead`](/pt-br/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` bytes | Gerencia automaticamente o nonce por mensagem + derivação da tag |

---

## HMAC {#hmac}

`core.mac.hmac` implementa a [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
em Verum puro:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

A construção com hash duplo resiste a ataques de extensão de comprimento que quebram
esquemas ingênuos `H(key || message)` sobre hashes Merkle–Damgård.

### Superfície da API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Tipo / Função | Tamanho da saída | Métodos / Assinatura | Uso típico |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC padrão, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Blocos internos/externos pré-absorvidos para MACs repetidos e verificação em tempo constante sob uma mesma chave |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, derivação de chaves com saída larga |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Interoperabilidade com protocolos legados (RFC 4226 HOTP, RFC 6238 TOTP) |

Todos os métodos `.verify(...)` e as funções livres `verify_hmac_*` delegam diretamente para [`core.subtle.constant_time.constant_time_eq`](/pt-br/docs/stdlib/subtle), para que os chamadores nunca caiam em comparações `==` com saída antecipada.

### Reutilização de chave com `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Quando muitas mensagens compartilham a mesma chave, `PreparedHmacSha256.new(key)`
absorve os blocos interno e externo com chave uma única vez e bifurca esses estados
a cada chamada `mac(data)`, evitando preenchimento repetido da chave e compressão
inicial de bloco. Trate um valor `PreparedHmacSha256` como material de chave secreta.
A execução nativa AOT de chamadas criptográficas que retornam arrays exige validação
separada conforme os [limites de armazenamento nativo de arrays](/pt-br/docs/architecture/codegen#storage-of-array-call-results).

### Início rápido — assinando e verificando um cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Use sempre constant_time_eq, nunca `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Carregue a chave de 32 bytes do seu gerenciador de segredos em produção.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Streaming — mensagens grandes {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` e interoperabilidade legada {#hmacsha1-and-legacy-interop}

Embora o SHA-1 esteja quebrado quanto à resistência a colisões em assinaturas digitais,
a RFC 6151 observa que a construção com chave do HMAC não entra em colapso da mesma
forma. `HmacSha1` e `hmac_sha1` existem para protocolos que exigem
HMAC-SHA-1 (notadamente os padrões RFC 4226 HOTP e RFC 6238 TOTP). Prefira
`hmac_sha256` em todos os protocolos novos.

### Vetores de teste de referência (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Para `key = 0x0b` repetido 20 vezes e `data = b"Hi There"`:

| Algoritmo | Tag esperada (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Considerações de segurança {#security-considerations}

- **A verificação em tempo constante é obrigatória.** Compare tags com
  [`core.subtle.constant_time.constant_time_eq`](/pt-br/docs/stdlib/subtle),
  nunca com `==`.
- **Dimensionamento de chave.** A RFC 2104 recomenda chaves pelo menos tão longas
  quanto a saída `L` do hash. Chaves maiores que o tamanho do bloco (`64` B para
  SHA-1/SHA-256, `128` B para SHA-384/SHA-512) são pré-resumidas para `L` bytes.
- **Verifique antes de analisar.** Autentique os quadros de transmissão antes de
  executar analisadores complexos de corpo.
- **Separe chaves por domínio.** Derive chaves HMAC separadas por protocolo via
  HKDF em vez de reutilizar uma mesma chave entre contextos.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implementa a [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
um autenticador **de uso único** de Wegman–Carter em GF(2^130 − 5) que produz uma
tag de 16 bytes a partir de uma chave de 32 bytes.

:::caution{title="Invariante de chave de uso único — nunca reutilize uma chave Poly1305"}
Autenticar duas mensagens distintas sob a mesma chave Poly1305 de 32 bytes
vaza o parâmetro secreto `r` e permite falsificação arbitrária de tags.
O código de aplicação quase sempre deve usar
[`core.security.aead.chacha20_poly1305`](/pt-br/docs/stdlib/security/aead#chacha20-poly1305),
que deriva uma nova chave de uso único a partir de `ChaCha20(key, counter = 0, nonce)`
por mensagem. Use `Poly1305` diretamente apenas ao construir uma AEAD personalizada
ou um protocolo que forneça uma chave garantidamente de uso único.
:::

### Superfície da API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Uso único
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Exemplo rápido {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Notas sobre o algoritmo e a implementação {#algorithm-and-implementation-notes}

1. Divide a chave de uso único de 32 bytes em `r = key[0..16]` (16 bytes inferiores)
   e `s = key[16..32]` (16 bytes superiores).
2. `Poly1305.new` aplica o clamping de `r` automaticamente (limpando os 4 bits superiores
   dos bytes 3, 7, 11, 15 e os 2 bits inferiores dos bytes 4, 8, 12).
3. Cada bloco de 16 bytes é acumulado sobre cinco membros `UInt32` de 26 bits
   com produtos intermediários `UInt64` e propagação preguiçosa de transporte
   módulo 2^130 − 5.
4. A redução final usa mascaramento de transporte sem desvios antes de somar `s`
   módulo 2^128 e serializar em little-endian.

`core.mac.poly1305` executa inteiramente em Verum puro sem FFI em C nem
flags de recurso separadas de aceleração por hardware.

### Vetor de teste de referência (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Organização de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/mac/mod.vr` | Módulo agregador que exporta `hmac` e `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` e funções de uso único |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` e `poly1305_mac` |

## Veja também {#see-also}

- [`core.hash`](/pt-br/docs/stdlib/hash) — resumos SHA-2 subjacentes e SHA-1 legado
- [`core.security.kdf`](/pt-br/docs/stdlib/security/kdf) — HKDF e PBKDF2 construídos sobre HMAC
- [`core.security.aead`](/pt-br/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (invólucro recomendado para Poly1305)
- [`core.subtle`](/pt-br/docs/stdlib/subtle) — comparação de tags em tempo constante (`constant_time_eq`) e zeragem
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
