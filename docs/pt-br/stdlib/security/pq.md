---
sidebar_position: 8
title: "pq — pós-quântica (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM e assinaturas pós-quânticas."
status: partial
status_detail: "Ring 5 (domain). Implementações em Verum puro de FIPS 203 ML-KEM, FIPS 204 ML-DSA e FIPS 205 SLH-DSA; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} passam sob o interpretador, com a paridade com AOT nativo acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/pt-br/docs/stdlib/security/pq"
---

# `core.security.pq` — criptografia pós-quântica {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — Encapsulamento de chaves e assinaturas pós-quânticas NIST em Verum puro**

:::info{title="Implementação em Verum puro"}

Todos os três padrões pós-quânticos do NIST — **ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204)
e **SLH-DSA / SPHINCS+** (FIPS 205, todos os 12 conjuntos de parâmetros SHA-2 e SHAKE) — são
implementados diretamente em Verum puro dentro de `core/security/pq/` sobre os módulos
SHA-2, SHA-3, SHAKE e CSPRNG de Verum, com zero shims C/C++ e zero
intrínsecas de runtime não registradas.

:::


## Início rápido {#quick-start}

Execute um ciclo determinístico de geração de chaves, encapsulamento e desencapsulamento FIPS 203 ML-KEM-768 em Verum puro:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Por que pós-quântica agora? {#why-post-quantum-now}

A criptografia clássica de chave pública (RSA, ECDH, ECDSA) baseia sua segurança na
dificuldade da fatoração de inteiros e do logaritmo discreto.
O **algoritmo de Shor**, executando em um computador quântico suficientemente
grande, resolve ambos em tempo polinomial. Nenhum computador quântico desse porte
existe hoje, mas:

- «Registrar agora, decifrar depois» — um adversário que registra os handshakes
  TLS de hoje pode decifrá-los assim que um computador quântico chegar.
  Dados com longa vida útil de confidencialidade (prontuários médicos, segredos
  de Estado) já estão em risco *hoje*.
- O NIST finalizou três padrões PQ em agosto de 2024. Navegadores e
  grandes CDNs já os implantaram em produção:
  - Chrome 131+ (X25519MLKEM768 como padrão).
  - Cloudflare (implantação ampla em todo o tráfego HTTPS).
  - Apple iMessage (implantação do PQ3).

Verum inclui todos os três padrões PQ do NIST finalizados em agosto de 2024:

| Padrão | Finalidade | Papel |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, antes Kyber) | Mecanismo de Encapsulamento de Chaves (KEM) | Substituto de ECDH clássico / híbrido |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, antes Dilithium) | Assinatura Digital | Substituto de RSA / ECDSA clássico |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, antes SPHINCS+) | Assinatura Digital | Proteção contra quebras de estrutura algébrica do ML-DSA — a segurança repousa apenas na resistência a colisões de hash |

## Quando eu preciso de criptografia PQ? {#when-do-i-need-pq-crypto}

Neste momento, para protocolos que exigem proteção contra «registrar agora, decifrar depois»:
componha uma troca de chaves **híbrida** `X25519 + ML-KEM-768` usando
`core.security.ecc.x25519`, `core.security.pq.ml_kem` e
`core.security.kdf.hkdf` (nota: `core.net.tls` / `core.net.tls13`
atualmente negocia `X25519` e `Secp256r1` clássicos e ainda não
conecta `X25519MLKEM768` nos handshakes TLS 1.3).

Híbrido significa: executar X25519 E ML-KEM-768 simultaneamente, combinar os
dois segredos compartilhados via HKDF. Seguro enquanto QUALQUER UM dos esquemas se mantiver —
proteção dupla tanto contra:

- Uma quebra clássica do ML-KEM (o esquema PQ é mais novo, menos estudado).
- Uma quebra quântica do X25519 (a ameaça de longo prazo).

Para assinaturas em certificados / atualizações de software: o ecossistema
ainda está em transição. ML-DSA é aprovado pelo FIPS, mas pouquíssimas cadeias
X.509 o usam hoje (compressão / tamanho de certificado é um obstáculo de
implantação). Use-o para autenticação interna serviço-a-serviço onde você
controla ambas as pontas; adie para PKI pública até o ecossistema de CAs acompanhar.

## Arquitetura: Verum puro {#architecture-pure-verum}

Todos os três módulos pós-quânticos são implementados diretamente em Verum puro, sem
interlayers C/C++ e sem dependências FFI externas:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 com aritmética polinomial NTT sobre `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) e `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 com aritmética NTT, amostragem por rejeição, assinatura protegida (hedged) ou determinística e assinatura/verificação vinculada a contexto.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA em todos os 12 conjuntos de parâmetros (SHA-2 e SHAKE, `s`/`f`) usando construção treehash estritamente iterativa, sem recursão.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### O que é ML-KEM? {#what-is-ml-kem}

Um **Mecanismo de Encapsulamento de Chaves** (KEM) é uma variante de duas mensagens da
criptografia de chave pública:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` é o segredo compartilhado (32 bytes no ML-KEM). Após uma rodada de
PKs e uma rodada de CTs, ambos os lados possuem `ss`. Diferentemente do ECDH, isso
é assimétrico — apenas o detentor de `sk_A` consegue desencapsular.

### Conjuntos de parâmetros {#parameter-sets}

O FIPS 203 §8 define três conjuntos de parâmetros:

| Variante | Categoria NIST | Segurança | PK | SK | CT | Uso |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Categoria 1 | ~128 bits | 800 B | 1632 B | 768 B | Restrito em tamanho |
| ML-KEM-768 | Categoria 3 | ~192 bits | 1184 B | 2400 B | 1088 B | **Padrão recomendado** (TLS) |
| ML-KEM-1024 | Categoria 5 | ~256 bits | 1568 B | 3168 B | 1568 B | Margem de alta segurança |

O híbrido `X25519MLKEM768` de TLS 1.3 / QUIC usa a variante intermediária
porque equilibra margem de segurança e largura de banda do handshake.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Constantes de comprimento
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operações
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // comprimento = variant.public_key_len()
    public secret_key: List<Byte>,    // comprimento = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // comprimento = variant.ciphertext_len()
    public shared_secret: List<Byte>, // comprimento = 32 sempre
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Pontos de entrada internos determinísticos FIPS 203 (para testes de resposta conhecida):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Métodos auxiliares na variante:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // sempre 32
}
```

### Erros {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // raro — apenas para entradas malformadas
```

Nota: em implantações corretas, **o desencapsulamento nunca falha para um
texto cifrado genuinamente inválido**. O ML-KEM é seguro contra IND-CCA2 via
transformação de Fujisaki-Okamoto; o texto cifrado de um atacante produz um
segredo compartilhado determinístico de «rejeição implícita» que o par usará,
levando a uma falha de autenticação a jusante em vez de
um erro observável. Isso protege contra oráculos de texto cifrado escolhido.

### Início rápido — viagem completa de PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice gera um par de chaves.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice publica alice.public_key; Bob a obtém.
    // … rede …

    // 3. Bob encapsula contra a PK de Alice.
    //    Ele obtém: um texto cifrado para enviar e um segredo compartilhado para guardar.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … envia bob_enc.ciphertext para Alice …

    // 4. Alice desencapsula com sua chave secreta.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### KEX híbrida PQ com X25519 {#pq-hybrid-kex-with-x25519}

O padrão canônico de TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// O cliente anuncia TANTO uma parte clássica quanto uma parte PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// O `key_share` do cliente enviado na rede = ecdh_pk || pq_kp.public_key

// O servidor recebe, encapsula e envia ambas as partes de volta:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Combinar: o segredo compartilhado «híbrido» é ecdh_ss || pq_ss, depois passado por HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Aplicações que precisam de acordo de chaves pós-quântico híbrido podem conectar essa
composição diretamente sobre `X25519`, `ml_kem` e `hkdf_sha256` (os handshakes
TLS 1.3 integrados em `core.net.tls` atualmente negociam `X25519` e
`Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### O que é ML-DSA? {#what-is-ml-dsa}

Um esquema de assinatura digital. Alice assina uma mensagem com sua chave
secreta; qualquer pessoa que detenha sua chave pública pode verificar a assinatura. Diferentemente do
ECDH/ML-KEM (segredo compartilhado entre duas partes), assinaturas oferecem
*verificabilidade pública*.

### Conjuntos de parâmetros {#parameter-sets-1}

FIPS 204 §3.6:

| Variante | Categoria NIST | Segurança | PK | SK | Sig | Uso |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Categoria 2 | ~128 bits | 1312 B | 2560 B | 2420 B | Restrito em tamanho |
| ML-DSA-65 | Categoria 3 | ~192 bits | 1952 B | 4032 B | 3309 B | **Padrão recomendado** |
| ML-DSA-87 | Categoria 5 | ~256 bits | 2592 B | 4896 B | 4627 B | Margem de alta segurança |

As assinaturas são muito maiores que as clássicas (assinatura ECDSA P-256 = 64
bytes). Cadeias de certificados passam a representar um custo perceptível de largura de banda — esse
é o principal bloqueio de adoção na PKI pública hoje.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Constantes
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operações
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Note que `ml_dsa_verify` retorna `Result<Bool, PqError>`:

- `Result.Ok(true)` — assinatura válida.
- `Result.Ok(false)` — assinatura inválida (incluindo comprimento de assinatura incorreto ou contexto com mais de 255 bytes).
- `Result.Err(PqError.InvalidKeyLength { ... })` — comprimento de chave pública incorreto.

### Exemplo rápido {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Signatário
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Verificador (parte separada, já possui kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Assinatura protegida (hedged) {#hedged-signing}

O FIPS 204 §6 define tanto assinaturas **determinísticas** quanto **protegidas (hedged)**.
A função `ml_dsa_sign` de Verum usa assinatura protegida: cada
assinatura amostra aleatoriedade nova do CSPRNG em tempo de execução,
combinada com o hash da mensagem. Isso defende contra ataques de injeção
de falhas em assinaturas determinísticas, preservando ao mesmo tempo as
propriedades de segurança de ambos os modos.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### O que é SPHINCS+ {#what-is-sphincs}

Um esquema de assinatura digital *sem estado baseado em hash*. A segurança repousa
na **resistência a colisões + resistência à segunda pré-imagem** da
função hash subjacente — e em nada mais. Nenhuma estrutura algébrica,
nenhuma suposição de reticulados, nenhum problema da teoria dos números.

Isso torna o SPHINCS+ a opção PQ mais conservadora disponível:
algoritmos quânticos conhecidos (variante de Grover e Brassard) limitam o
ataque a um fator de trabalho genérico O(2^(n/2)), que é o mesmo
piso que toda primitiva baseada em hash enfrenta. Se a criptanálise de reticulados
avançar mais rápido do que o esperado e o ML-DSA cair, o SPHINCS+ é a
alternativa que não compartilha o mesmo modo de falha.

### Compromissos em relação ao ML-DSA {#trade-offs-vs-ml-dsa}

| Propriedade | SPHINCS+ | ML-DSA |
|---|---|---|
| Chave pública | 32–64 B | 1,3–2,6 KB |
| Chave secreta | 64–128 B | 2,5–4,9 KB |
| Assinatura | 7,8–49,9 KB | 2,4–4,6 KB |
| Vazão de assinatura | lenta (~3–100 ms) | rápida (~0,5–2 ms) |
| Vazão de verificação | rápida (~30–200 µs) | rápida (~50–200 µs) |
| Suposição de segurança | apenas resistência a colisões de hash | reticulados (M-LWE / M-SIS) |

A maioria das implantações em produção usa ML-DSA como assinatura primária
e SPHINCS+ como proteção adicional — por exemplo, certificados híbridos X.509
que assinam de forma cruzada com ambos os esquemas. A aplicação pode
confiar na união; um atacante precisa quebrar ambos.

### Doze conjuntos de parâmetros {#twelve-parameter-sets}

Doze conjuntos de parâmetros padronizados (FIPS 205 §10.1 Tabela 2):

* **Família de hash** — SHA-2 ou SHAKE.
* **Nível de segurança** — 128 / 192 / 256 bits PQ.
* **Variante** — `s` (assinatura pequena, assinatura mais lenta) ou `f` (assinatura rápida, assinatura maior).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Os acessores de tamanho por variante espelham os do ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 ou 5
    public fn is_fast(&self) -> Bool;          // true para variantes `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Assinatura protegida (padrão) {#hedged-signing-default}

`slh_dsa_sign` é protegida (hedged) conforme FIPS 205 Alg. 19/22: uma aleatoriedade
nova de `n` bytes (`opt_rand`) é obtida de `core.random.secure.secure_random_bytes(n)`
e alimentada diretamente em `PRF_msg(SK.prf, opt_rand, M')`. Se o CSPRNG
retornar menos de `n` bytes, ela recai para `PK.seed` (modo
determinístico) — a assinatura permanece válida; a única perda é a resistência
à injeção de falhas. Pontos de entrada determinísticos (`slh_dsa_sign_deterministic`) e
vinculados a contexto (`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`)
também são exportados.

### Quando escolher qual variante {#when-to-choose-which-variant}

| Cenário | Recomendado |
|---|---|
| Orçamento mínimo de chave pública on-chain; assinar uma vez | `SlhDsaSha2_128s` |
| Assinatura rápida para streaming de logs de alta vazão | `SlhDsaSha2_128f` |
| Piso PQ máximo de 256 bits; assinar uma vez, verificar muitas | `SlhDsaSha2_256s` |
| Pilha criptográfica totalmente SHAKE | `SlhDsaShake_*` correspondente |

---

## Considerações de segurança {#security-considerations}

### Rejeição implícita no ML-KEM {#implicit-rejection-in-ml-kem}

A função `decapsulate` do ML-KEM **nunca** retorna um erro limpo de «texto cifrado
inválido» para uma entrada bem-formada com o comprimento correto.
Um atacante que envia um texto cifrado arbitrário recebe de volta um
segredo compartilhado determinístico — especificamente, `Hash(sk, ct)` — que
ele não consegue prever sem `sk`.

Essa é a propriedade fundamental da transformação de Fujisaki-Okamoto: o uso
a jusante do segredo compartilhado «errado» leva a falhas de autenticação
bem distantes do desencapsulamento, não dando ao atacante nada para
aprender.

Seu protocolo deve continuar usando o segredo compartilhado retornado e
deixar que a autenticação AEAD normal falhe. **Não** trate como caso especial
um texto cifrado que «parece errado» rejeitando-o antecipadamente — isso vaza
informação.

### Armazenamento de chaves {#key-storage}

- Chaves secretas ML-KEM têm 1,6–3,2 KiB — não são um único valor denso como
  um escalar ECDH de 32 bytes. Armazene-as com cuidado; não troque trechos
  com outras chaves.
- Chaves secretas ML-DSA têm 2,5–4,9 KiB.
- Limpe a memória ao descartar; prefira cofres de chaves em hardware para chaves de longo prazo.

### Canais laterais {#side-channels}

- Todos os três esquemas são implementados em Verum puro com disciplina de tempo
  constante; as operações em reticulados e em árvores de hash evitam desviar com
  base em bits secretos.
- A multiplicação polinomial (o caminho crítico) usa transformadas numéricas
  (NTT) que são nativamente em tempo constante.
- Zero tabelas indexadas por bits secretos.

### Híbrido com clássico — recomendado {#hybrid-with-classical-recommended}

Nenhum dos esquemas PQ passou pelas décadas de escrutínio criptanalítico
que RSA / ECC tiveram. O consenso da comunidade (NIST, IETF, Chrome,
Cloudflare, …) é implantar **híbridos** no futuro previsível.
Mesmo que uma quebra do ML-KEM seja descoberta, a perna clássica X25519
mantém o handshake seguro.

Componha `X25519` + `ml_kem` + `hkdf_sha256` sempre que um protocolo exigir
troca de chaves híbrida (`core.net.tls` atualmente negocia `X25519` e
`Secp256r1` clássicos).

### Replay de assinatura {#signature-replay}

ML-DSA oferece *não-repúdio* sobre quem assinou uma mensagem, mas NÃO
prevenção de replay. Sempre inclua um identificador único (nonce,
timestamp, número de sequência) na mensagem assinada se replay for uma
preocupação.

---

## Características de desempenho {#performance-characteristics}

Todos os três esquemas executam por meio de implementações em Verum puro de
NTT, SHA-2 e SHA-3/SHAKE sem bibliotecas C externas. As operações do ML-KEM
levam menos de um milissegundo em código nativo (várias vezes mais lentas que
ECDH X25519); a assinatura com ML-DSA tem latência variável devido ao laço de
amostragem por rejeição; as variantes `f` do SLH-DSA otimizam a latência de
assinatura ao custo de assinaturas maiores, enquanto as variantes `s` minimizam
o tamanho da assinatura.

## Vetores de teste {#test-vectors}

Vetores publicados de resposta conhecida ACVP do NIST cobrem ML-KEM, ML-DSA e
SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Os diretórios de testes de conformidade ficam em `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` e `core-tests/security/pq/sphincs_plus`
(passando sob o interpretador; a paridade com AOT nativo é acompanhada separadamente).

---

## Estrutura de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 conjuntos de parâmetros |
| `core/security/pq/mod.vr`          | Reexportações públicas |

## Módulos relacionados {#related-modules}

- [`core.security.ecc.x25519`](/pt-br/docs/stdlib/security/ecc) — combine
  com ML-KEM para KEX híbrida PQ.
- [`core.security.kdf.hkdf`](/pt-br/docs/stdlib/security/kdf) — combine
  segredos compartilhados híbridos via HKDF.
- [`core.net.tls`](/pt-br/docs/stdlib/net/tls/) — transporte TLS 1.3 (atualmente negocia `X25519` e `Secp256r1`).

## Referências {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — design híbrido de TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
