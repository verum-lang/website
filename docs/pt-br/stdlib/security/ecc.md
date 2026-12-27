---
sidebar_position: 7
title: ecc — criptografia de curva elíptica
description: "Assinaturas Ed25519, X25519 ECDH, NIST P-256 ECDSA/ECDH, ECVRF (RFC 9381) e assinaturas de limiar amigáveis a emparelhamento BLS12-381."
status: unverified
status_detail: "Anel 1.5 (primitiva de bytes). Implementações em Verum puro de Ed25519, NIST P-256, X25519, ECVRF e BLS12-381. As suítes de conformidade em core-tests/security/ecc/* permanecem não verificadas no inventário; X25519 reproduz vetores da RFC 7748 no interpretador e BLS12-381 executa nativamente no Nível 1 AOT."
locale: "pt-br"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/pt-br/docs/stdlib/security/ecc"
---

# `core.security.ecc` — criptografia de curva elíptica {#core-security-ecc-elliptic-curve-cryptography}

**Anel 1.5 (`byte-primitive`) — Assinaturas de curva elíptica, troca de chaves, VRF e emparelhamentos em Verum puro**

:::info{title="Implementações de curvas em Verum puro"}

`core.security.ecc` fornece implementações em Verum puro de **Ed25519**
(RFC 8032), **NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) e **BLS12-381**
(assinaturas, emparelhamentos e agregação de limiar conforme IETF draft-05),
além de **X25519** (RFC 7748) respaldado pela intrínseca VBC registrada
`verum.x25519.scalar_mult`, sem shims em C/C++ e sem intrínsecas não
registradas. A descompressão de pontos BLS12-381, o emparelhamento de
Ate ótimo, o multiemparelhamento e a bilinearidade em Verum puro executam
nativamente no Nível 1 AOT sem libc fora da ABI documentada do sistema
operacional.

:::

O módulo declara cinco interfaces de curva.

| Primitiva | Curva | Caso de uso |
|---|---|---|
| **`ed25519`** | Edwards25519 | Esquema de assinatura moderno padrão — SSH, Signal, WireGuard, certificados TLS 1.3 modernos, JWTs EdDSA. Compacto (32 B pk / 64 B sig), rápido, determinístico. |
| **`x25519`** | Curve25519 (Montgomery) | Primitiva ECDH padrão — troca de chaves TLS 1.3 / QUIC, fluxos triple-DH estilo X3DH. Combina-se com `pq.ml_kem` para o híbrido pós-quântico `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Implantações validadas pela FIPS, JWS ES256, suítes ECDSA do TLS. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Função Aleatória Verificável — eleição de líder, sorteio (sortition), loteria, NSEC5. Reutiliza o par de chaves Ed25519. |
| **`bls12_381`** | BLS12-381 (amigável a emparelhamento) | Assinaturas de limiar + multiassinatura + agregadas, backend de emparelhamento ZK (Halo2 / KZG10). Adotada por Eth2 PoS, Drand, Filecoin, Zcash Sapling, certificados compactos do Algorand, Chia. |

## Início rápido {#quick-start}

Derive uma chave pública Ed25519 a partir de uma semente de 32 bytes, assine uma mensagem deterministicamente conforme a RFC 8032 e verifique que qualquer adulteração falha na autenticação:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` implementa assinatura Ed25519 determinística e
verificação estrita conforme RFC 8032 §5.1.7 em Verum puro sobre GF(2^255 − 19).
É a escolha moderna padrão de assinatura para SSH, JWT (`EdDSA`), COSE,
certificados X.509 e assinatura de lançamentos.

### Superfície da API {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Item | Assinatura | Notas |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Extrai 32 bytes de `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Derivação determinística de chave pública (`SHA-512(seed)`, clamping, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Entradas em fatia validadas para comprimento exato de semente de 32 bytes |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Assinatura determinística RFC 8032 §5.1.6 (sem RNG na assinatura) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Assinatura baseada em fatias retornando array fixo ou `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Verificação estrita RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Verificação estrita baseada em fatias |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Produz o layout de interoperabilidade de 64 bytes `seed \|\| public_key` |

### Semântica estrita de validação {#strict-validation-semantics}

`verify` e `verify_slices` rejeitam codificações não canônicas e pontos de
ordem pequena antes de verificar a equação da assinatura:

- Escalar `S >= L` retorna `Ed25519Error.Malformed`.
- Chave pública comprimida ou codificação `R` não canônica, ou qualquer chave
  pública / `R` de ordem pequena, retorna `Ed25519Error.Malformed`.
- Incompatibilidade de assinatura retorna `Ed25519Error.VerificationFailed`
  cego a valores (sem expor detalhes internos).

### Exemplo rápido — assinar e verificar com Ed25519 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` implementa NIST P-256 (`secp256r1`) em Verum puro
com aritmética de Montgomery CIOS 8×32 bits, adição projetiva completa de
Renes–Costello–Batina, assinatura ECDSA determinística conforme RFC 6979,
assinatura ECDSA não determinística, acordo de chaves ECDH e conversão
ASN.1 DER `ECDSA-Sig-Value` para interoperabilidade com X.509 / TLS / Sigstore.

### Superfície da API {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B comprimida ou 65 B não comprimida SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // largura fixa r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Categoria | Métodos em `P256` / `P256PublicKey` | Notas |
|---|---|---|
| Geração e importação de chaves | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Valida escalares privados em `[1, n - 1]` e rejeita pontos SEC 1 fora da curva ou identidade; `public_key` emite SEC 1 não comprimida de 65 bytes (`0x04 \|\| x \|\| y`) |
| Acordo de chaves ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Retorna coordenada `x` compartilhada em big-endian de 32 bytes; passe por HKDF antes do uso simétrico |
| ECDSA determinístico (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Deriva o nonce `k` deterministicamente via HMAC-SHA-256 DRBG (eliminando recuperação de chave por reutilização de nonce) |
| ECDSA aleatorizado | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Extrai um novo nonce `k` do CSPRNG por assinatura |
| Verificação ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Verificações estritas de intervalo FIPS 186-5 §6.4.2 (`r, s` em `[1, n - 1]`) e `VerificationFailed` cego a valores |
| Interoperabilidade ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Converte entre largura fixa `r \|\| s` e DER estrito `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Exemplo rápido — P-256 ECDSA, codificação DER e ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // ECDSA determinístico RFC 6979 + ida e volta DER para X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Acordo de chaves ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### O que é ECDH e por que precisamos dele? {#what-is-ecdh-and-why-do-we-need-it}

Duas partes querem concordar sobre um segredo compartilhado sem nunca
enviá-lo pela rede. Solução clássica: [troca de chaves de
Diffie–Hellman](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← aleatório                     b  ← aleatório
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Ambos terminam com S = g^(ab)
```

Um atacante observando a rede vê `A` e `B`, mas, para derivar `S`,
precisa calcular `a` a partir de `g^a` (o **problema do logaritmo
discreto**, considerado difícil).

A construção de Diffie-Hellman funciona em qualquer grupo em que o
logaritmo discreto seja difícil. O **Diffie-Hellman de Curva Elíptica**
(ECDH) usa um grupo de pontos sobre uma curva elíptica em vez de
inteiros módulo um primo — chaves menores para o mesmo nível de
segurança (32 bytes contra ~400 bytes).

### Por que Curve25519? {#why-curve25519}

Daniel J. Bernstein projetou a Curve25519 em 2005 com algumas escolhas
brilhantes que a tornam a curva ECC mais amplamente implantada hoje:

1. **Equação:** `y^2 = x^3 + 486662 x^2 + x` sobre o corpo primo
   `2^255 - 19` (daí "25519").
2. **Forma de Montgomery + escada de Montgomery** — a estrutura do
   algoritmo dominante executa naturalmente em tempo constante, sem
   desvios. Não é necessário nenhum cuidado especial para evitar canais
   laterais de temporização.
3. **Todos os escalares são válidos** — não é preciso verificar se um
   escalar aleatório de 32 bytes cai no intervalo válido. Basta aplicar o
   clamping e usar.
4. **Sem ataques de subgrupo de ordem prima** — pontos de subgrupo
   pequeno são exatamente os "pontos de ordem baixa" que mapeiam para o
   segredo compartilhado todo zero, os quais a RFC 8446 / RFC 7748
   recomendam rejeitar (o que nossa biblioteca faz automaticamente).
5. **Rápida em software.** ~50–100× mais rápida que P-256 ou P-384 sem
   aceleração de hardware. Boa para dispositivos móveis / embarcados.

Adoção: padrão no TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi —
essencialmente todos os protocolos de segurança modernos.

### Contexto pós-quântico {#post-quantum-context}

O ECDH clássico cai diante do algoritmo de Shor em um computador
quântico. A solução híbrida pós-quântica atual no TLS 1.3 / QUIC é a
troca de chaves **combinada** `X25519MLKEM768` (Chrome 131+, Cloudflare
~36% do HTTPS, Apple iMessage): executa X25519 E ML-KEM-768
simultaneamente e, em seguida, aplica KDF a ambos os segredos
compartilhados juntos. A troca é segura se QUALQUER UM dos dois for
seguro — uma garantia dupla tanto contra quebras clássicas do ML-KEM
quanto contra quebras quânticas do ECDH.

Uma construção híbrida precisa tanto da multiplicação escalar X25519
quanto do encapsulamento de chave ML-KEM. O Verum declara as duas
interfaces separadamente. [Referência do ML-KEM](/pt-br/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Tipos
    X25519SecretKey,        // [Byte; 32] — escalar com clamping
    X25519PublicKey,        // [Byte; 32] — coordenada u
    X25519SharedSecret,     // [Byte; 32] — resultado do DH
    X25519Error,
    // Tamanhos
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — ponto base da RFC 7748 (u=9)
    // Operações
    X25519,                 // tipo de namespace
};

public type X25519Error is
    | AllZeroOutput         // o par enviou um ponto de ordem baixa (ataque!)
    | BackendNotReady;      // backend intrínseco ausente (erro de compilação)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Todos os três tipos de 32 bytes são aliases de tipo semânticos `[Byte; 32]`
que distinguem claramente chaves secretas, chaves públicas e segredos
compartilhados nas assinaturas da API.

## Início rápido — troca ECDH completa {#quick-start-full-ecdh-exchange}

### Configurando ambas as pontas {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (localmente)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (localmente)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Troca pela rede: Alice envia alice_pk para Bob, Bob envia bob_pk para Alice ---

// Alice calcula o segredo compartilhado
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob calcula o segredo compartilhado
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Usando o segredo compartilhado — sempre via HKDF {#using-the-shared-secret-always-via-hkdf}

O segredo compartilhado bruto **não** é seguro para uso direto como chave
AEAD. Sempre passe-o pelo HKDF para obter chaves de sessão distribuídas
uniformemente:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... derive mac_key e nonce_iv de forma semelhante ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Essa é a forma básica da cadeia "early secret" → "handshake secret" →
"master secret" do TLS 1.3.

### Vetores de teste determinísticos {#deterministic-test-vectors}

Para testes reprodutíveis, forneça diretamente um escalar com clamping:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes aplica o clamping automaticamente
```

Esse é o escalar `alice` da RFC 7748 §6.1; combine-o com o escalar de Bob
da mesma RFC para testes determinísticos de ida e volta.

---

## Detalhes do algoritmo — para especialistas {#algorithm-details-for-professionals}

### Clamping de escalares (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

O X25519 exige que os escalares satisfaçam:

```
scalar[0]  &= 248     // zera os 3 bits inferiores
scalar[31] &= 127     // zera o bit mais alto
scalar[31] |=  64     // define o segundo bit mais alto
```

Efeitos:

1. O bit mais alto é fixo → a contagem de iterações da escada de
   Montgomery é constante independentemente do escalar secreto. Crucial
   para tempo constante.
2. Zerar os 3 bits inferiores garante que o escalar seja um múltiplo do
   cofator (8) → remove qualquer contribuição da componente de torção de
   ordem pequena.
3. Definir o bit 254 garante escalares ≥ 2^254 → bloqueia uma classe de
   ataques contra escalares fracos.

Nossos `secret_key_from_bytes` e `generate_secret_key` aplicam esse
clamping automaticamente. Os chamadores nunca veem um escalar sem
clamping.

### Escada de Montgomery (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

A multiplicação escalar `k * P` em uma curva de Montgomery usa a **escada
de Montgomery**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

Na prática, as implementações usam uma **troca condicional** (`cswap`)
para unificar ambos os desvios em um único caminho de código em tempo
constante. É isso que torna a Curve25519 notoriamente fácil de
implementar com segurança.

A API X25519 delega a multiplicação escalar da Curve25519 para
`verum.x25519.scalar_mult`, que é registrada no registro de intrínsecas
VBC e dá suporte tanto à derivação de chave pública quanto ao ECDH.

### Ponto base {#base-point}

O ponto base da RFC 7748 é `u = 9`. Calcular `public_key(sk)` executa a
escada sobre o ponto base:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # na representação de Montgomery
```

`BASE_POINT` é exposto publicamente como `[Byte; 32]` (representação
little-endian de 9) para quem precisar calcular `sk * G` explicitamente —
por exemplo, verificação em lote de múltiplas chaves públicas.

### Rejeição de saída toda zero {#all-zero-output-rejection}

Quando o par envia um "ponto de ordem baixa" (um dos 12 pontos de ordem
pequena na Curve25519), o segredo compartilhado `sk * peer_pk` é **o ponto
todo zero**. Isso pode acontecer:

- **Acidentalmente** — implementações ruins gerando chaves inválidas.
- **Maliciosamente** — em certos cenários de ataque a handshakes TLS, um
  `segredo compartilhado todo zero` permite que o atacante force as
  chaves de sessão para um valor conhecido.

Tanto a RFC 8446 §7.4.2 quanto a RFC 7748 §6.1 exigem a rejeição de
segredos compartilhados todos zero. A função `diffie_hellman` do Verum
faz isso automaticamente e retorna `Result.Err(X25519Error.AllZeroOutput)`. Os
chamadores devem tratar esse erro como uma falha fatal de handshake.

### Tamanhos e conversões {#sizes-and-conversions}

Todos os três tipos são `[Byte; 32]` na rede:

- **Chave secreta**: escalar com clamping, bytes em little-endian. Nunca
  revele.
- **Chave pública**: coordenada u (Montgomery-X) de `sk * G`. Segura para
  enviar em claro.
- **Segredo compartilhado**: coordenada u de `sk * peer_pk`. Passe pelo
  HKDF antes de usar.

### Propriedade contributiva — por que `AllZeroOutput` importa {#contributory-property-why-allzerooutput-matters}

A RFC 7748 especifica que `X25519(k, u)` **é** a coordenada u de `k * u`.
Ela NÃO especifica se isso deve ser rejeitado para valores u
"degenerados". A RFC chama essa escolha de "contributiva" vs. "não
contributiva":

- **Contributiva** (o que TLS 1.3 / QUIC fazem): rejeita a saída toda
  zero. Exige que ambas as partes contribuam de forma não trivial para o
  segredo.
- **Não contributiva** (o que o Signal faz): aceita a saída toda zero e
  deriva chaves adicionais a partir dela. Isso permite que um participante
  decida unilateralmente o segredo compartilhado.

Adotamos o comportamento contributivo por padrão porque é disso que o
TLS 1.3 precisa. Se você precisar do comportamento não contributivo
(Signal, algumas variantes do X3DH), capture `AllZeroOutput` e continue.

---

## Considerações de segurança {#security-considerations}

`X25519.generate_secret_key()` preenche um array fixo a partir do
sistema operacional. Ambos os construtores de chave secreta X25519 zeram
os três bits inferiores do primeiro byte, zeram o bit mais alto do último
byte e definem o próximo bit mais alto. `X25519.diffie_hellman` verifica
todos os 32 bytes após a multiplicação escalar e retorna
`X25519Error.AllZeroOutput` para um resultado todo zero.

### O que você precisa tratar {#what-you-must-handle}

- **Armazenamento de chaves secretas.** Escalares de 32 bytes com
  clamping são tão sensíveis quanto chaves de longo prazo. Armazene em
  um keystore seguro; zere a memória ao descartar (consulte
  [`core.subtle`](/pt-br/docs/stdlib/subtle) para `core.subtle.zeroize.secure_zero`).
- **KDF subsequente.** Nunca use o `X25519SharedSecret` bruto como chave
  AEAD. Passe-o pelo HKDF com um salt e contexto `info` específicos do
  protocolo (consulte [`kdf`](/pt-br/docs/stdlib/security/kdf)).
- **Prevenção contra replay.** O ECDH sozinho não impede ataques de
  replay. Combine com um nonce ou número de sequência.
- **Autenticação.** O ECDH efêmero-efêmero fornece sigilo perfeito
  futuro, MAS nenhuma autenticação. Combine com assinaturas (Ed25519 ou
  ML-DSA) se você precisar saber que está falando com o par correto.

### Ataque de ponto de ordem baixa em detalhes {#low-order-point-attack-in-detail}

Se o par enviar:

- O ponto identidade (`u = 0`),
- A coordenada `y` de um ponto de 2-, 4- ou 8-torção, ou
- Uma das 9 coordenadas u específicas de "ordem pequena" listadas em
  [Curve25519](https://cr.yp.to/ecdh.html),

então `sk * peer_pk` sempre será igual à identidade, independentemente
da sua chave secreta. Isso significa que o segredo compartilhado é
idêntico para todo participante — o atacante sabe qual é.

Nossa função `diffie_hellman` calcula o resultado, compara-o com o
padrão todo zero e retorna `AllZeroOutput` para que o handshake falhe
com segurança.

### DH não autenticado — a metade que falta {#unauthenticated-dh-the-missing-half}

O X25519 fornece **confidencialidade** (o atacante não consegue descobrir
o segredo compartilhado), mas NÃO **autenticação** (o atacante pode se
passar pelo par em um ataque man-in-the-middle). Protocolos reais
combinam o ECDH com:

- **Chaves efêmeras assinadas por certificado** (TLS 1.3 com
  `CertificateVerify`).
- **Chaves de identidade pré-compartilhadas** (Signal, Noise).
- **TOFU / verificação de impressão digital** (known-hosts do SSH).

A primitiva `X25519` sozinha é uma camada de uma pilha maior de
autenticação. Não a utilize isoladamente a menos que ambos os lados já
possuam um canal autenticado.

---

## Vetores de teste — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Esses valores vêm da RFC 7748 e fornecem os resultados esperados para a
multiplicação escalar. A operação de clamping disponível pode ser
exercitada separadamente.

---

## Organização de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/ecc/ed25519.vr`   | Assinaturas Ed25519 em Verum puro (RFC 8032) |
| `core/security/ecc/p256.vr`      | ECDH e ECDSA NIST P-256 em Verum puro (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | ECDH por escada de Montgomery Curve25519 / X25519 (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI em Verum puro conforme RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Operações de grupo BLS12-381, emparelhamento de Ate ótimo, assinaturas IETF e limiar em Verum puro |

## Módulos relacionados {#related-modules}

- [`core.security.pq.ml_kem`](/pt-br/docs/stdlib/security/pq) — combine
  com X25519 para o híbrido pós-quântico `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/pt-br/docs/stdlib/security/kdf) — sempre
  pós-processe o segredo compartilhado por meio de HKDF.
- [`core.subtle`](/pt-br/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero` para limpar a
  memória do escalar; `core.subtle.constant_time.constant_time_eq` se você comparar chaves
  públicas.
- [`core.net.tls`](/pt-br/docs/stdlib/net/tls/) — consome X25519 no
  `key_share` do handshake TLS 1.3.

## Referências {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 `key_share`
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [O projeto fiat-crypto](https://github.com/mit-plv/fiat-crypto) — pesquisa sobre síntese de aritmética de corpo verificada
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Recommendations for Discrete Logarithm-based Cryptography

---

## ECVRF — Função Aleatória Verificável (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

Uma VRF é uma função pseudoaleatória "verificável": o detentor da chave
secreta produz uma saída única para qualquer entrada mais uma *prova* de
correção; qualquer pessoa com a chave pública pode verificar a prova. A
saída é infalsificável e pseudoaleatória mesmo em relação à chave pública.

### Onde VRFs são usadas {#where-vrfs-are-used}

* **Eleição justa de líder** — proponente de bloco selecionado por VRF
  sobre uma semente de rodada. A liderança é verificável, mas
  imprevisível antecipadamente.
* **Sorteio (sortition)** em comitês ponderados por participação
  (Algorand, drand).
* **Antienumeração no DNS** — NSEC5 usa VRF para ocultar o conjunto de
  existência dos registros de zona.
* **Loteria / distribuição de VRF-NFT** — aleatoriedade comprovadamente
  justa on-chain.

### Suíte de cifras {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — grupo Edwards25519 +
hash SHA-512 + hash-to-curve try-and-increment. Esta é a suíte de cifras
ECVRF padrão fornecida por `core.security.ecc.vrf`.

### Tamanhos na rede {#wire-sizes}

| Objeto | Tamanho |
|--------|---------|
| Chave secreta (= semente Ed25519) | 32 B |
| Chave pública | 32 B |
| Prova π (Γ‖c‖s = 32+16+32) | 80 B |
| Saída β (SHA-512 da codificação canônica de Γ) | 64 B |

### Reutilização de chave com Ed25519 {#key-reuse-with-ed25519}

A sk de 32 bytes **é** a semente Ed25519 bit a bit; a pk de 32 bytes
**é** a chave pública Ed25519 bit a bit. A separação de domínio vem da
tag de suíte ECVRF (`0x03`) prefixada em cada hash interno, de modo que
uma única chave de conta atende a ambos os protocolos sem falsificação
entre protocolos (a RFC 9381 §3 endossa esse uso duplo).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Provar — determinístico; mesmo (sk, alpha) → mesmo (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — pseudoaleatório)

// Verificar — rejeição em modo estrito (s ≥ L, Γ fora da curva, pk de ordem baixa)
// aparece como VrfError tipado.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Sorteio numérico em [0, modulus) — livre de viés via rejeição.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinismo {#determinism}

Assim como a assinatura Ed25519, a prova ECVRF é **totalmente
determinística**. Nenhuma aleatoriedade nova no momento da prova. O
nonce determinístico é derivado de `sk` e `alpha` via SHA-512 (RFC 9381
§5.4.2.2).

### Referências {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Histórico do rascunho IRTF CFRG — `draft-irtf-cfrg-vrf-15` (consolidado na RFC 9381 sem erratas).

---

## BLS12-381 — assinaturas de limiar amigáveis a emparelhamento {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 é a curva elíptica amigável a emparelhamento adotada por
protocolos modernos que precisam de assinaturas curtas além de
composição de limiar/agregada: Eth2 PoS, Drand, Filecoin, Zcash
Sapling/Orchard, certificados compactos do Algorand, Chia.

### Resumo da curva {#curve-summary}

* Corpo primo 𝔽_p com p ≈ 2³⁸¹ (segurança clássica de ~128 bits).
* G1: subgrupo de ordem prima de E(𝔽_p) de ordem r ≈ 2²⁵⁵.
  Ponto comprimido: **48 B**.
* G2: subgrupo de ordem prima de E'(𝔽_p²) de mesma ordem r.
  Ponto comprimido: **96 B**.
* GT: raízes r-ésimas da unidade em 𝔽_p¹². Alvo de emparelhamento. **576 B** (12 × 48 B).
* Emparelhamento e: G1 × G2 → GT (Ate ótimo, laço de Miller de ~64 bits).

### Duas suítes de cifras {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // chave pública G1 (48 B), assinatura G2 (96 B) — padrão Eth2 / Drand
    | MinSig;   // chave pública G2 (96 B), assinatura G1 (48 B) — Filecoin StorageMarket
```

O rascunho da IETF fixa ambas. `MinPk` é canônica para BFT de
validadores com limiar + multiassinatura (toda cadeia moderna de
conjunto de validadores a utiliza). `MinSig` é canônica onde assinaturas
individuais predominam.

Misturar suítes dentro de uma agregação dispara `BlsError.AggregateMismatch`
em tempo de execução — a regra estrutural que evita a maioria dos bugs
de BLS em produção.

### Superfície da API {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Geração de chaves.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Assinar + verificar.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Multiassinatura (todos assinam a mesma m). PoP exigida primeiro.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Aggregate-verify (cada signatário tem sua própria mensagem).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` implementa `Display`, `Debug`, `PartialEq` e `Eq`, permitindo asserções diretas de igualdade (`==` / `!=`) e diagnósticos formatados em todas as oito variantes de erro.

### Limiar (Shamir t-de-n) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Combina ≥ t frações em uma assinatura completa sob a chave pública do grupo.
// Interpolação de Lagrange em 𝔽_r sobre IDs de fração distintos.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` e `G2Point.hash_to_curve(msg, dst)`
implementam a RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. As tags DST são
fixadas por `BlsCipherSuite.dst()` conforme o rascunho da IETF §4.2.3.

### Implementação em Verum puro {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` é uma implementação completa **100% em
Verum puro** sem FFI, sem shims em C/C++ e sem intrínsecas não
registradas:

- **Aritmética de corpo e torre**: aritmética de Montgomery CIOS em membros de 32 bits sobre `UInt64` (12 membros para `F_p`, 8 membros para `F_r`) e a torre de extensões completa `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Leis de grupo e verificações de subgrupo**: fórmulas projetivas completas de adição `E_1` / `E_2`, verificações rápidas de pertinência aos subgrupos `G1` / `G2` e hash-to-curve SSWU da RFC 9380 com mapas de 11-isogenia / 3-isogenia e limpeza de cofator.
- **Emparelhamentos e assinaturas**: emparelhamento de Ate ótimo (`pairing`) e multiemparelhamento (`multi_pairing`) com exponenciação final ótima, assinatura/verificação BLS conforme IETF draft-05, provas de posse (`prove_possession` / `verify_possession`), agregação de assinaturas e chaves públicas e reconstrução de limiar de Shamir `t`-de-`n` (`threshold_combine`).
- **Execução nativa no Nível 1 AOT**: descompressão de pontos (`G1Point.from_compressed` / `G2Point.from_compressed`), emparelhamento de Ate ótimo, multiemparelhamento e bilinearidade executam nativamente tanto no Nível 1 AOT quanto no Nível 0, sem libc fora da ABI documentada do sistema operacional.

### Referências {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — Assinaturas BLS da IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — Fixação de parâmetros do BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing to Elliptic Curves
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — truque anti-rogue-key
