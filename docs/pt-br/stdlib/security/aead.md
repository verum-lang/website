---
sidebar_position: 6
title: "aead — Cifras AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Cifragem autenticada com dados associados. AES-128/256-GCM e ChaCha20-Poly1305. A camada AEAD usada por TLS 1.3 e QUIC."
status: unverified
status_detail: "Anel 1.5 (primitiva de bytes). Implementações em Verum puro de AES-GCM e ChaCha20-Poly1305. As suítes permanecem não verificadas no inventário de conformidade; testes de resposta conhecida passam no interpretador, enquanto AOT nativo compartilha limitações de lowering de campos de array de bytes compactados."
locale: "pt-br"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/pt-br/docs/stdlib/security/aead"
---

# `core.security.aead` — cifragem autenticada {#core-security-aead-authenticated-encryption}

**Anel 1.5 (`byte-primitive`) — Cifragem autenticada com dados associados em Verum puro**

## Início rápido {#quick-start}

Sele e abra uma mensagem com `chacha20_poly1305_seal` / `chacha20_poly1305_open`, e verifique que a adulteração dos dados associados (AAD) falha na autenticação:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // Adulterar o AAD falha na autenticação de forma limpa
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## O que é AEAD e por que isso importa? {#what-is-aead-and-why-does-it-matter}

**AEAD** significa **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (Cifragem Autenticada com Dados Associados). É a forma moderna
e *não opcional* de cifrar dados que podem ser adulterados em trânsito.

Um esquema AEAD faz três coisas em uma única chamada:

1. **Cifra** texto simples → texto cifrado (usando uma chave compartilhada + nonce
   único).
2. **Autentica** o texto cifrado — produz uma tag curta (16 bytes)
   que o receptor verifica.
3. **Autentica dados associados (AAD)** — bytes extras que *não*
   são cifrados, mas *são* cobertos pela tag (cabeçalhos de pacote,
   metadados de roteamento, …).

Se o texto cifrado ou o AAD forem modificados em trânsito, a decifragem falha
de forma limpa com um erro `TagMismatch` — o texto simples nunca é exposto.
Isso previne classes inteiras de ataques:

- **Inversão de bits (bit-flipping)** no texto cifrado (ataque clássico ao modo CTR).
- Ataques de **oráculo de preenchimento (padding-oracle)** (ataque clássico ao modo CBC).
- Ataques de **texto cifrado escolhido** em geral.

TLS 1.3 (RFC 8446) exige AEAD. QUIC (RFC 9001) exige AEAD.
As antigas suítes de cifras CBC "encrypt-then-MAC" do TLS 1.2 estão
obsoletas porque eram um remendo de AEAD que implementava a verificação
de MAC de forma sutilmente incorreta em muitas implementações.

Se você estiver cifrando dados que serão armazenados ou transmitidos: use
um AEAD. Não AES bruto + HMAC bruto. Não CBC + HMAC-then-encrypt.
AEAD. Sempre.

## Dois AEADs, um único formato de API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 API AEAD (mesmo formato para ambos)              │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Verum puro        │              │  Verum puro (ARX)        │
   │  Padrão TLS/QUIC   │              │  Software em tempo const.│
   └────────────────────┘              └──────────────────────────┘
```

Ambos os AEADs expõem o mesmo contrato `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, retornando
`Result<(), GcmError>` para AES-GCM e `Result<(), AeadError>` para
ChaCha20-Poly1305.

## Qual AEAD devo usar? {#which-aead-should-i-use}

| Cenário | Recomendação |
|---|---|
| Servidor com AES-NI, cifrando em massa | AES-128-GCM ou AES-256-GCM |
| Cliente móvel, sensível à bateria | ChaCha20-Poly1305 |
| Embarcado sem aceleração AES | ChaCha20-Poly1305 |
| Você precisa de segurança de longo prazo (50+ anos) | AES-256-GCM |
| Você está armazenando dados em repouso | qualquer um — AES-256-GCM é comum |
| Interop com TLS 1.3 | negociado no handshake |
| Interop com QUIC | herda a negociação do TLS 1.3 |

Na dúvida, **siga o que a especificação do protocolo recomenda**. Para
novos projetos sem restrições de protocolo, **AES-128-GCM em hosts
com AES-NI, ChaCha20-Poly1305 em hosts sem** — que é o que o
TLS 1.3 realmente negocia na prática.

## As três regras rígidas — leia duas vezes {#the-three-hard-rules-read-twice}

1. **Nunca reutilize um nonce com a mesma chave.** Nem uma vez. A
   reutilização de nonce quebra tanto AES-GCM quanto ChaCha20-Poly1305 *catastroficamente*
   — o atacante pode recuperar a chave de autenticação e forjar
   mensagens arbitrárias. A biblioteca padrão fornece AES-GCM e
   ChaCha20-Poly1305; esquemas resistentes ao mau uso de nonce, como
   AES-GCM-SIV e XChaCha20-Poly1305 de nonce estendido, não são fornecidos
   atualmente. Para toda cifra distribuída, os nonces devem ser **únicos por
   (chave, mensagem)**.

2. **Nunca trunque a tag.** A tag completa de 16 bytes é a
   garantia de autenticação. Truncar para 8 ou 12 bytes
   enfraquece drasticamente o limite contra falsificação.

3. **Nunca exponha texto simples parcial de uma decifragem com falha.** A
   biblioteca já impõe isso: `decrypt` verifica a tag *antes* de
   revelar qualquer texto simples. Se você chamar os primitivos de nível
   inferior diretamente, deve preservar essa invariante.

Essas não são peculiaridades específicas de Verum — são regras universais de AEAD.
Toda implantação segura de AEAD as obedece.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### O que é AES-GCM? {#what-is-aes-gcm}

AES-GCM combina AES em **modo Contador (Counter)** (para confidencialidade) com
**GHASH** (um MAC de hash polinomial sobre GF(2^128)). Definido em
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Padronizado no TLS a partir da versão 1.2 e obrigatório no TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — formato idêntico; a chave é &AesKey256 (32 bytes)
```

### IV de 12 bytes — a convenção TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

Nossa API aceita **apenas** IVs de 12 bytes. A NIST SP 800-38D também permite
IVs de comprimento arbitrário por meio de uma derivação interna `GHASH(IV || 0^s || len(IV))`,
mas:

- IVs de 12 bytes usam a construção direta `J_0 = IV || 0x00000001`
  (mais rápida, mais simples).
- Todo protocolo moderno (TLS 1.3, QUIC, material de origem GCM-SIV,
  IPsec ESP) padroniza em 12.
- Comprimentos de IV fora do padrão são uma armadilha de mau uso: a derivação
  GHASH de fallback custa um bloco AES-ECB extra e confunde o
  modelo de unicidade de nonce.

Ao expor apenas o caminho de 12 bytes, tornamos a reutilização de nonce mais difícil de
escrever por acidente.

### Exemplo rápido {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Selar
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … envia ct + tag (e aad) pela rede …

    // Abrir
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 bytes, do seu cofre de chaves
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API encrypt/decrypt idêntica à de Aes128Gcm
```

### Algoritmo — para profissionais {#algorithm-for-professionals}

#### Configuração {#setup}

```
H    = E_K(0^128)                    # "subchave de hash" — chave GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # contador inicial (caso de IV de 96 bits)
```

#### Cifragem {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # modo contador começando em J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # a tag de autenticação
```

- `GCTR_K(counter, plain)` aplica XOR em plain com `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` é o hash polinomial em GF(2^128) com chave H;
  polinômio de redução `x^128 + x^7 + x^2 + x + 1`.

#### Decifragem {#decrypt}

Verifique a tag *primeiro*:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

A comparação da tag usa
[`constant_time_eq`](/pt-br/docs/stdlib/subtle) — essencial para
evitar ataques de temporização que, de outra forma, permitiriam que um atacante forjasse
tags byte a byte.

### Aspectos internos e implementação do GHASH {#ghash-internals-and-implementation}

GHASH é um hash universal de Wegman-Carter em GF(2^128). Para cada
bloco de 16 bytes, aplica-se XOR dele no acumulador e, em seguida, multiplica-se o
acumulador por `H` em GF(2^128). O polinômio de redução é
representado com bits invertidos como `0xE1` no byte alto de um bloco de
16 bytes — veja `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` é uma implementação em **Verum puro** sem
shims em C FFI e sem flags separados de aceleração por hardware.
Como a cifra de bloco AES subjacente em Verum puro usa tabelas de consulta
S-box, prefira `ChaCha20Poly1305` quando for necessária execução em tempo
constante puramente em software em hardware compartilhado.

Para enquadramento na rede em chamada única (`ciphertext || tag`), o módulo
também fornece `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` e
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### O que é? {#what-is-it}

A construção AEAD da RFC 8439 que combina ChaCha20 com Poly1305. A
beleza desse projeto:

- **Poly1305 é um MAC de uso único** — mas a construção deriva uma
  chave Poly1305 nova por mensagem a partir de `ChaCha20(key, counter=0, nonce)`.
- Todo par único (chave, nonce) recebe sua própria chave Poly1305
  independente. A disciplina de chave de uso único é automática — você
  não precisa pensar nisso.
- Os dados são cifrados com `ChaCha20(key, counter=1..N, nonce)`.
- Tudo executa apenas sobre ADD, XOR e multiplicação inteira nos
  primitivos subjacentes. **Naturalmente em tempo constante em software.**

É isso que o torna o AEAD preferido para dispositivos móveis e embarcados.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Apelidamento do tipo de nonce: `ChaChaNonce` de `cipher/chacha20.vr` também
é `[Byte; 12]`, portanto pode ser usado de forma intercambiável com o
tipo `[Byte; 12]` dos parâmetros de AEAD.

### Exemplo rápido {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algoritmo — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Derivar chave Poly1305 de uso único a partir do primeiro bloco ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Cifrar texto simples começando em counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Montar a entrada do MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Calcular a tag.
tag = Poly1305(poly_key, mac_data)
```

Verificação: recalcule `tag` a partir do texto cifrado+AAD recebido,
compare com a tag da rede usando `constant_time_eq` e só então
decifre com `ChaCha20_XOR`.

### Notas de implementação {#implementation-notes}

`core.security.aead.chacha20_poly1305` executa inteiramente em Verum puro
sobre `core.security.cipher.chacha20` e `core.mac.poly1305`, sem consultas
a tabelas e sem flags separados de aceleração por hardware.
Para enquadramento `ciphertext || tag` em chamada única, use
`chacha20_poly1305_seal` e `chacha20_poly1305_open`.

### Vetores de teste — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Considerações de segurança — compartilhadas por ambos os AEADs {#security-considerations-shared-by-both-aeads}

### Unicidade de nonce — a regra nº 1 {#nonce-uniqueness-the-1-rule}

Tanto AES-GCM quanto ChaCha20-Poly1305 **quebram catastroficamente** se um
par (chave, nonce) cifrar duas mensagens diferentes:

- O atacante aplica XOR nos dois textos cifrados e obtém o XOR dos dois
  textos simples — quebra clássica de cifra de fluxo.
- Pior: o atacante pode recuperar a chave de autenticação e forjar
  mensagens arbitrárias para aquele (chave, nonce).

Estratégias para garantir unicidade:

1. **Nonces baseados em contador** — mantenha um contador de 64 bits por chave,
   serializado nos 8 bytes inferiores do nonce de 12 bytes. A construção
   mais comum em TLS / QUIC.
2. **Nonces aleatórios de 96 bits** — ~2^48 nonces antes de colisão pelo
   limite do aniversário. Aceitável para alguns bilhões de mensagens por chave.
3. **XOR com um número de sequência** — o TLS 1.3 na prática faz XOR do seu
   número de sequência de registro em um IV estático fixo por chave. Isso é
   determinístico, mas garante unicidade contanto que o número de sequência
   não dê a volta.

A API de Verum **não** impõe unicidade de nonce — isso é responsabilidade do
chamador. Se você não tiver certeza, consulte como o seu protocolo alvo
faz isso.

### Limites de comprimento de mensagem {#message-length-limits}

- **AES-GCM**: máx. `2^36 - 32 = ~64 GiB` por mensagem. O limite
  vem do contador de 32 bits + tamanho de bloco de 128 bits. Rotacione as chaves
  antes de se aproximar disso.
- **ChaCha20-Poly1305**: máx. `2^38 - 64 = 274_877_906_880` bytes (~256 GiB) por mensagem (`(2^32 - 1) × 64`, já que o contador `0` deriva a chave Poly1305 de uso único).

Na prática, o TLS 1.3 rotaciona chaves *muito* abaixo desses limites
(a cada 2^24 ≈ 16 M de registros).

### Falsificação de tag {#tag-forgery}

Ambos os AEADs têm tags de 128 bits. A falsificação exige 2^128 tentativas em
média — computacionalmente inviável. Não trunque.

### Semântica de dados associados autenticados (AAD) {#authenticated-associated-data-aad-semantics}

- AAD é autenticado, mas **não é cifrado**. Ele trafega em texto
  claro.
- Uso típico: cabeçalhos de protocolo (tipo de registro TLS, número de
  pacote QUIC, metadados de roteamento).
- AAD + texto simples são vinculados criptograficamente. Modifique qualquer
  um sem a chave → `TagMismatch`.

NÃO coloque segredos em AAD. Isso é texto simples.

### Quando ChaCha20-Poly1305 é ligeiramente mais seguro {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 tem uma vantagem arquitetural sobre AES-GCM: ele
NÃO precisa de uma implementação de AES em tempo constante (o que é difícil
em software). Em plataformas sem AES-NI, o AES de referência
torna-se o caminho vulnerável a ataques de temporização por cache; ChaCha20 é naturalmente
seguro contra ataques de temporização.

Por esse motivo, a AWS recomenda ChaCha20-Poly1305 para cifragem no lado do cliente
em dispositivos móveis, e o Google deu forte preferência a ele para
QUIC no Android.

---

## Organização dos arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## Módulos relacionados {#related-modules}

- [`core.security.cipher.aes`](/pt-br/docs/stdlib/security/cipher#aes) — a cifra de bloco subjacente.
- [`core.security.cipher.chacha20`](/pt-br/docs/stdlib/security/cipher#chacha20) — a cifra de fluxo subjacente.
- [`core.mac.poly1305`](/pt-br/docs/stdlib/mac#poly1305) — o MAC de uso único dentro do ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/pt-br/docs/stdlib/subtle) — verificação de tag em tempo constante.
- [`core.security.kdf.hkdf`](/pt-br/docs/stdlib/security/kdf) — normalmente usado para derivar a chave AEAD de um segredo compartilhado.

## Referências {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — a interface AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — suíte de cifras TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — uso de AEAD no TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — proteção de pacotes QUIC
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
