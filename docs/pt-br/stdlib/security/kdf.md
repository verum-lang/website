---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 e Argon2id"
description: "Funções de derivação de chaves — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) e Argon2id intensiva em memória (RFC 9106)."
status: partial
status_detail: "HKDF e PBKDF2 residem no Ring 1.5 (byte-primitive) e passam sob o interpretador (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id reside no Ring 5 (domain) e core-tests/security/kdf/argon2 permanece não verificado no inventário de conformidade."
locale: "pt-br"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/pt-br/docs/stdlib/security/kdf"
---

# `core.security.kdf` — funções de derivação de chaves {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — Funções de derivação de chaves e alongamento de senhas em Verum puro**

| Submódulo | Padrão | Ring | Entropia de entrada | Uso típico |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | IKM de alta entropia (ECDH, CSPRNG, HSM) | Cronogramas de chaves TLS 1.3 / QUIC, subchaves separadas por domínio |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Senhas de baixa entropia | Alongamento de senhas FIPS 140, SCRAM-SHA-256, KDFs legadas |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Senhas de baixa entropia | Hashing moderno de senhas intensivo em memória e derivação de chaves |

## Início rápido {#quick-start}

Derive chaves independentes de 32 bytes separadas por domínio a partir de material de chave de entrada compartilhado com `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Contexto independente de separação de domínio produz uma chave distinta
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## O que é uma KDF e por que precisamos dela? {#what-is-a-kdf-and-why-do-we-need-one}

Uma **Função de Derivação de Chaves** (KDF — *Key Derivation Function*)
transforma um segredo em muitos segredos. Você tem um segredo "raiz" —
talvez a saída de uma troca Diffie-Hellman, uma senha mestra ou um
segredo carregado de um HSM — e precisa extrair dele:

- uma chave de cifragem AEAD,
- uma chave MAC separada,
- um IV / nonce,
- subchaves específicas da aplicação (uma por sessão, uma por inquilino, …),

todos criptograficamente independentes. Você não pode simplesmente fatiar
o segredo raiz: e se ele tiver 128 bits, mas você precisar de três
chaves de 256 bits? E se você precisar de independência criptográfica
entre subchaves para que o vazamento de uma não comprometa as outras?

Uma KDF resolve exatamente isso. Forneça a ela:

1. algum **material de chave de entrada** (IKM — *input keying material*) — o seu segredo raiz,
2. um **salt** opcional — uma string não secreta usada para diversificar,
3. uma string **info** por saída — uma tag de separação de domínio,
4. o **comprimento de saída desejado**.

Ela devolve bytes de saída criptograficamente fortes e com aparência
independente. Valores diferentes de `info` produzem chaves independentes
a partir do mesmo IKM; não há maneira (dada a criptografia atual) de
recuperar o IKM a partir da saída ou prever uma saída a partir de outra.

## HKDF — a resposta padrão {#hkdf-the-standard-answer}

Existem várias KDFs em circulação (PBKDF2, Argon2, scrypt, KDF1, KDF2,
X9.63). Para a maioria dos protocolos modernos, a resposta certa é o
**HKDF**, definido na [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Padronizado.
- Construído sobre HMAC, de modo que sua segurança se reduz à segurança
  do hash subjacente.
- Suporta comprimento de saída arbitrário.
- Usado pelo cronograma de chaves do TLS 1.3, derivação de chaves do
  QUIC, Protocolo Signal, derivação moderna de tokens OAuth, WireGuard,
  framework Noise, …

**PBKDF2 / Argon2 / scrypt são bichos diferentes** — são KDFs *baseadas
em senha*, projetadas para serem lentas. Use-as para senhas, não para
derivação de chaves de sessão. O HKDF é para quando você já possui um
IKM de alta entropia (segredo compartilhado DH, bytes aleatórios).

## Dois estágios: Extract e depois Expand {#two-stage-extract-then-expand}

O HKDF funciona em dois estágios:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ bytes de saída
  salt ───▶│ baseado em  │        │  baseado em  │
           │    HMAC     │        │     HMAC     │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                               comprimento│
```

**Extract** comprime uma entrada potencialmente fraca (IKM + salt) em
uma *chave pseudoaleatória* (PRK) distribuída uniformemente e de tamanho
fixo.

**Expand** recebe a PRK e um contexto (`info`) e produz o número
solicitado de bytes de saída por meio de uma cadeia de HMACs.

Você pode combiná-los em uma única chamada
(`hkdf_sha256(salt, ikm, info, len, out)`) ou usá-los separadamente
quando quiser reutilizar a PRK para vários contextos `info` diferentes.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Variante SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Variante SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Variante SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — retorna PRK de tamanho fixo {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` é tratado conforme a RFC 5869 §2.2 como uma string
  preenchida com zeros do comprimento da saída do hash (32/48/64 bytes
  de 0x00). Isso é seguro, mas o HKDF sem salt é ligeiramente mais fraco
  do que com salt; passe sempre um salt se você tiver um.

### Expand — qualquer comprimento de saída até 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // deve ter ≥ 32 bytes (HashLen)
    info: &[Byte],    // contexto de separação de domínio (pode ser vazio)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Combinada — Extract + Expand em uma chamada {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — formato idêntico, hash diferente
```

### Erros {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — você solicitou mais de 255 × HashLen bytes. Solução:
  use um hash mais largo (SHA-512: 16320 B) ou duas PRKs com valores
  `info` diferentes.
- `InvalidPrk` — a PRK fornecida para `expand` é menor que HashLen. Só
  acontece se você contornou `extract`.

### Constantes {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Início rápido — derivando chaves de sessão a partir de um segredo compartilhado {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Passo 1. Diffie-Hellman nos fornece um segredo compartilhado de 32 bytes (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Passo 2. Use HKDF para derivar chaves separadas para cifragem +
    //          autenticação + um salt de nonce, cada uma parametrizada por
    //          uma string `info` distinta para separação de domínio.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt: qualquer coisa não secreta; ID de sessão, transcrição de handshake,
    // identificador de protocolo — tudo funciona. Aqui usamos um rótulo constante.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

As três strings `info` (`"aead key"`, `"mac key"`, `"nonce iv"`)
fornecem **separação de domínio** — mesmo que todas as três chaves
derivem do mesmo segredo compartilhado, a cadeia HMAC em `expand` garante
que elas sejam criptograficamente independentes.

## Extract + reutilização da PRK para vários Expands {#extract-reuse-prk-for-several-expands}

Quando você deseja várias chaves a partir do mesmo IKM sem executar
`extract` novamente:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extrai uma vez.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Expande várias vezes com diferentes info.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Esse padrão é como o TLS 1.3 deriva todo o seu cronograma de chaves a
partir de uma única PRK derivada do handshake.

## Algoritmo — para especialistas {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Se `salt` estiver vazio, use `HashLen` bytes zero como salt. A saída
tem `HashLen` bytes de comprimento.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i é um único byte
OKM  = T(1) || T(2) || ... || T(N), truncado para L bytes
```

`i` é um contador de um byte começando em 1; `N ≤ 255` é o que limita a
saída a `255 × HashLen` bytes.

A propriedade de encadeamento (`T(i)` depende de `T(i-1)`) é o que confere
ao HKDF sua resistência contra o enfraquecimento por ataques paralelos.

### Por que não apenas HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Porque isso produz uma saída fixa de 32 bytes, não de comprimento
arbitrário. O HKDF-Expand encapsula o HMAC em uma construção em modo
contador que permite solicitar qualquer comprimento até 255 × HashLen.

### Por que T(i) encadeado em vez de HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

O encadeamento frustra uma classe de ataques em que o atacante obtém uma
saída inicial e tenta usá-la para prever uma saída posterior. Com o
encadeamento, calcular T(3) exige calcular primeiro T(1) e T(2); não há
atalho.

## Qual variante devo usar? {#which-variant-should-i-use}

| Protocolo que você está implementando | Use |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (herda da cifra negociada no TLS 1.3) | o que o TLS escolheu |
| Framework Noise | HKDF-SHA-256 (padrão) ou -SHA-512 (alta segurança) |
| Protocolo Signal | HKDF-SHA-256 |
| Protocolo personalizado, meta de segurança de 128 bits | HKDF-SHA-256 |
| Protocolo personalizado, meta de segurança de 256 bits ou pronto para PQ | HKDF-SHA-512 |

Para um novo projeto, **HKDF-SHA-256 é quase sempre a escolha certa**.
O HKDF-SHA-512 dobra o orçamento de saída e oferece uma margem de
segurança maior contra ataques futuros, mas custa cerca de 2× em taxa de
transferência.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

O TLS 1.3 define uma camada sobre o HKDF-Expand com uma codificação de
`info` específica:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Essa struct `HkdfLabel` torna-se o parâmetro `info`. O prefixo
`"tls13 "` dá ao TLS 1.3 sua própria separação de domínio em relação a
outros protocolos que usam o mesmo HKDF.

A biblioteca padrão do Verum fornece HKDF no nível de primitiva; o
wrapper `HKDF-Expand-Label` do TLS 1.3 (`hkdf_expand_label`) vive em
`core.net.tls13.keyschedule.hkdf_label` porque sua codificação é
específica do TLS. A derivação de chaves equivalente do QUIC (RFC 9001)
reutiliza `HKDF-Expand-Label` do TLS 1.3 literalmente.

## Desempenho {#performance}

O custo do HKDF-Expand é dominado pelas chamadas HMAC em sua cadeia: um
HMAC por `HashLen` bytes de saída. Com a referência HMAC em Verum puro:

| Tamanho da saída | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1,3 ms | ~1,6 ms | ~1,6 ms |

## Vetores de teste — RFC 5869 §A {#test-vectors-rfc-5869-a}

Verificação pontual:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Considerações de segurança {#security-considerations}

- **Reutilização de salt é aceitável** — ao contrário de nonces, salts do
  HKDF podem (e normalmente devem) ser estáveis por implantação. O
  padrão comum é um identificador de protocolo como `"tls13 key"` ou
  `"my-app-v1 session"`.

- **Reutilização da PRK entre domínios é segura se `info` diferir.** O
  HKDF é projetado especificamente para permitir que você extraia uma vez
  e expanda muitas vezes.

- **O IKM deve ter ≥ `HashLen` × 8 bits de entropia** para obter segurança
  total do hash subjacente.

- **Truncar a saída é seguro** — ao contrário de uma tag MAC, a saída do
  HKDF pode ser usada em qualquer comprimento até o seu máximo sem
  comprometer a segurança (os bytes de saída são criptograficamente
  independentes).

- **HKDF NÃO é um hash de senha.** Se o seu IKM for uma senha de usuário
  (baixa entropia, 10–30 bits), use PBKDF2 / Argon2 / scrypt em vez
  disso. O HKDF pressupõe que o IKM já tenha alta entropia.

## Erros comuns {#common-mistakes}

1. **Usar `info` vazio em todo lugar.** Casos de uso diferentes para
   chaves derivadas do mesmo IKM DEVEM ter valores `info` diferentes.
   Caso contrário, você estará derivando a mesma chave para propósitos
   diferentes, o que quebra a separação de domínio.

2. **Usar HKDF para fazer hash de senhas.** O HKDF não foi projetado
   para ser lento. O hashing de senhas exige uma função intensiva em
   memória (memory-hard) e de custo ajustável (Argon2id, scrypt).

3. **Solicitar mais de 255 × HashLen bytes.** Esse é um limite rígido da
   construção — o contador de 1 byte no Expand. Se você precisar de mais,
   use SHA-512 (máximo de 16 KiB) ou extraia duas vezes com salts
   diferentes.

4. **Passar a PRK como IKM para um segundo extract.** Não é assim que o
   HKDF foi projetado. Em vez disso, extraia uma vez, expanda muitas
   vezes.

## `pbkdf2` — KDF baseada em senha (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Ring 1.5) implementa o alongamento de chaves baseado
em iterações para senhas de baixa entropia e interoperabilidade com FIPS 140 /
SCRAM em todas as três larguras de HMAC SHA-2.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Restrição | Valor | Erro em caso de violação |
|---|---|---|
| `out_len` | `1..=1_048_576` (limite de 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` usa `PreparedHmacSha256` internamente para que os
preenchimentos (pads) interno e externo do HMAC da senha sejam absorvidos uma
vez por derivação em vez de uma vez por iteração.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // O NIST SP 800-63B recomenda >= 600.000 iterações para HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Para armazenamento de senhas em formato PHC com piso mínimo imposto de
iterações (`MIN_PBKDF2_ITERATIONS = 100_000`) e verificação em tempo constante,
consulte [`core.security.password_hash`](/pt-br/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — KDF intensiva em memória Argon2id (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Ring 5) implementa Argon2id conforme a RFC 9106
(versão `0x13`) em Verum puro, apoiado por BLAKE2b (RFC 7693), `H'` de
comprimento variável, compressão BlaMka `G`/`P` e indexação híbrida de blocos
independente e dependente de dados. Ele fornece ambos:

- **`Argon2idHasher`** — hashing de senhas com piso da OWASP implementando
  `PasswordHasher` (também reexportado de `core.security.password_hash`),
  produzindo e verificando strings PHC padrão
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — derivação direta de chaves conforme a RFC 9106 com suporte
  às entradas opcionais `secret` (pepper) e `associated_data`.

### Constantes e perfis nomeados {#constants-and-named-profiles}

| Constante / Perfil | Valor | Observações |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Versão fixa da RFC 9106 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | O salt padrão para hash de senha é de 16 bytes (`derive_raw` aceita `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | A tag padrão do hasher é de 32 bytes (`derive_raw` aceita `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Imposto por `validate_params` e `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Imposto por `validate_params` e `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Imposto em conjunto com `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Padrão sensível da OWASP (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Perfil de login interativo |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Proteção de chaves offline de alta segurança |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Fornecido pelo operador | Construído diretamente ou via `Argon2idProfile.custom(m, t, p)` |

### Superfície de API {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Exemplos rápidos — hashing de senhas PHC e derivação bruta de chaves {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Padrões OWASP Sensitive: 19 MiB, 2 iterações, 1 faixa, salt CSPRNG de 16 bytes, tag de 32 bytes
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` impõe os limites da especificação RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`)
para que vetores de teste da RFC 9106 e chamadores de KDF personalizada
funcionem diretamente; para armazenamento de senhas de usuário, prefira sempre
`Argon2idHasher`, que impõe os pisos mais elevados de memória e iterações da
OWASP tanto em `hash` quanto em `verify`.

## Organização de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b em Verum puro (RFC 9106, Ring 5) |

## Módulos relacionados {#related-modules}

- [`core.mac.hmac`](/pt-br/docs/stdlib/mac) — PRF subjacente para HKDF e PBKDF2.
- [`core.hash.crypto`](/pt-br/docs/stdlib/hash) — hashes SHA-2 subjacentes.
- [`core.security.password_hash`](/pt-br/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — protocolo `PasswordHasher` e wrappers no formato modular PHC.
- [`core.net.tls`](/pt-br/docs/stdlib/net/tls/) — consome HKDF para o cronograma de chaves do TLS 1.3.

## Referências {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — orientação de iterações para verificadores de senha
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — prova de segurança do HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` do TLS 1.3.
