---
sidebar_position: 6
title: "hash — resumos, agrupados por garantia"
description: "checksum / fast / crypto / legacy. Os quatro não são intercambiáveis, e a linha mount declara em qual deles você confia."
status: unverified
locale: "pt-br"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/pt-br/docs/stdlib/hash"
---

# `core.hash` — funções hash, agrupadas pela garantia que oferecem {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Uma função hash é escolhida pela propriedade de que você precisa, e as quatro
propriedades abaixo **não** são intercambiáveis. Este módulo é dividido por
garantia — não por família de algoritmo, não por época — para que a linha `mount`
no ponto de chamada já declare aquilo em que o chamador confia, e uma escolha
errada fique visível na revisão sem abrir o arquivo.

| módulo | garantia | usar para | nunca usar para |
|---|---|---|---|
| `core.hash.checksum` | detecta corrupção ACIDENTAL | integridade de transmissão/armazenamento contra ruído | qualquer coisa que um atacante possa manipular |
| `core.hash.fast` | rápido, bem distribuído, NÃO criptográfico | tabelas hash, sketches, sharding, chaves de cache | endereçamento por conteúdo, deduplicação, assinaturas |
| `core.hash.crypto` | resistente a colisões e pré-imagem | compromissos, assinaturas, derivação de chaves, endereçamento por conteúdo | — |
| `core.hash.legacy` | criptográfico por projeto, QUEBRADO na prática | apenas onde um protocolo de rede exige exatamente esses bytes | qualquer propriedade de segurança |

Autenticação com chave não é um hash — veja [`core.mac`](/pt-br/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Somas de verificação (checksums) detectam inversões de bits, gravações truncadas e setores defeituosos. Elas não oferecem
nenhuma propriedade de segurança: produzir uma segunda entrada com o mesmo CRC
é um exercício de álgebra linear, não um ataque. Use quando o adversário for
ruído.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Rápidos, sem chave, não criptográficos. O padrão certo para tabelas hash,
sketches de cardinalidade, sharding e chaves de cache.

**O único risco:** eles não possuem chave e seus detalhes internos são públicos, portanto
um atacante que escolha as entradas pode calcular colisões e degradar uma
tabela hash para uma lista — uma negação de serviço por complexidade algorítmica. Quando
as entradas cruzarem uma fronteira de confiança, proteja o hash com chave usando
[`core.mac.hmac`](/pt-br/docs/stdlib/mac), ou inicialize a semente do sketch a partir de
[`core.random.secure`](/pt-br/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Nada aqui é uma escolha livre. A resistência a colisões do SHA-1 está morta
(SHAttered, 2017; colisões de prefixo escolhido desde 2020). A resistência a pré-imagem
ainda se sustenta, razão pela qual a RFC 6455 pode continuar usando-o: a
chave de aceitação do WebSocket é um eco de handshake que não deriva nenhuma propriedade
de segurança do resumo. Nunca use SHA-1 para assinaturas, certificados,
compromissos ou deduplicação.

## `core.hash.crypto` — os resumos resistentes a colisões {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="A validação do SHA-256 é específica de backend"}

No macOS arm64, uma chamada comum de `Sha256.digest` no interpretador conclui e
corresponde a cada byte esperado do resumo para uma entrada de resposta conhecida que cruza um bloco.
Isso exercita atualizações, compressão, preenchimento e finalização na
[implementação `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr),
incluindo sua conversão de comprimento inferida `UInt64.to_be_bytes()`.

Esse resultado não estabelece conformidade completa do algoritmo, outras implementações
de hash nem execução nativa de resumos. Consumidores nativos de arranjos mantêm
[limites de armazenamento e fluxo de controle](/pt-br/docs/architecture/codegen#storage-of-array-call-results).
Verificações focadas de conversão LLVM/JIT não validam um programa AOT completo
de resumo. Cada algoritmo e backend precisa de sua própria validação.

:::

Três famílias de hash são fornecidas como primitivas de primeira classe:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. O
  padrão do TLS 1.3, ecossistemas de assinatura e resumos padrão de transmissão.
* **SHA-3 e SHAKE** (`sha3`) — esponja Keccak-f[1600] da FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Usado por
  esquemas pós-quânticos (ML-KEM, ML-DSA, SLH-DSA) e cargas de trabalho XOF.
* **BLAKE3** (`blake3`) — hash rápido moderno com três modos
  (sem chave / com chave / KDF com vinculação de contexto) e um modo XOF
  de saída extensível. Padrão para endereçamento por conteúdo, compromisso Merkle
  moderno e streaming rápido.

| Variante | Tamanho do bloco / taxa | Tamanho da saída | Uso típico |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Padrão HKDF do TLS 1.3, maioria das assinaturas, somas de verificação, IDs de entrada Rekor v1 |
| SHA-384 | 128 B | 48 B | Suíte `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash interno do Ed25519, HKDF-SHA512, variantes de saída larga |
| SHA3-256 | 136 B (taxa) | 32 B | Resumo por esponja FIPS 202, derivações de chaves pós-quânticas |
| SHA3-512 | 72 B (taxa) | 64 B | Resumo por esponja larga FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (taxa) | arbitrário (XOF) | Expansão de matrizes e sementes ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B (padrão) / arbitrário (XOF) | endereçamento por conteúdo, IPFS CIDv1, compromisso Merkle, streaming rápido |

Todas as três famílias — SHA-2 (`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE
(`sha3`) e BLAKE3 (`blake3`) — são implementadas em Verum puro usando
aritmética inteira sem ramificações e em tempo constante, sem dependências externas em C
e sem despacho separado para intrínseco criptográfico do host.

## Superfície da API {#api-surface}

### Tipo + construtores {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Estado de streaming
let mut s: Sha256 = Sha256.new();

// Chamada única (one-shot)
let digest: [Byte; 32] = Sha256.digest(data);
```

### Operações de streaming {#streaming-operations}

Use `update` para alimentar bytes e `finalize` para consumir um estado de streaming.
Para SHA-256, `fork()` copia as palavras de encadeamento, a contagem de bytes e o bloco parcial.
Quando várias mensagens compartilham um prefixo, absorva-o uma única vez e faça `fork` antes de anexar
cada sufixo. Finalizar um ramo deixa os outros disponíveis.
O programa de resposta conhecida verifica ambos os resumos após um fork dentro de um bloco.
[Teste de fork do SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Constantes de tamanho {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (herdado do SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Primitiva de compressão de baixo nível (SHA-512) {#low-level-compression-primitive-sha-512}

Exposta para SHA-384, SHA-512/256 e qualquer outro esquema baseado em SHA-512
que compartilhe a função de compressão:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Uso básico {#basic-usage}

### Hash em chamada única (one-shot) {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Streaming (para entradas grandes) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 para saídas mais largas {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Suponha que você queira uma chave de 512 bits para derivar duas subchaves de 256 bits.
    Sha512.digest(&concat(password, salt))
}
```

## Detalhes dos algoritmos {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Processa blocos de 512 bits (64 bytes).
- 64 rodadas por bloco.
- Oito registradores de trabalho de 32 bits (H[0..8]).
- Serialização big-endian para o resumo final.
- Valores iniciais de H — primeiros 32 bits das partes fracionárias das raízes
  quadradas dos primeiros 8 primos (2..19).
- Constantes de rodada K[0..64] — primeiros 32 bits das partes fracionárias das
  raízes cúbicas dos primeiros 64 primos.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Processa blocos de 1024 bits (128 bytes).
- 80 rodadas por bloco.
- Oito registradores de trabalho de 64 bits.
- Campo de comprimento de 128 bits no preenchimento (propagação de vai-um entre
  `length_hi` + `length_lo` no estado do fluxo).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Compressão idêntica à do SHA-512, diferindo apenas em:

- Os valores iniciais de H (FIPS §5.3.4, obtidos das partes fracionárias das
  raízes quadradas dos primos 23..53).
- A saída final é truncada para H[0..6] (384 bits = 48 bytes).

O módulo `sha384.vr` é, portanto, um invólucro fino de streaming que
reutiliza `sha512.compress_block` diretamente.

## Vetores de teste {#test-vectors}

As tabelas abaixo fornecem saídas esperadas padrão para verificar uma
implementação. Elas não estabelecem que cada variante e backend tenha
passado por uma execução completa de conformidade FIPS ou NIST CAVP.

| Entrada | Saída SHA-256 (hex) |
|---|---|
| `""` (vazio) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Entrada | Saída SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Entrada | Saída SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

Descarga VCS: `vcs/specs/L1-core/security/sha2_kat.vr` (forma) e
execuções orientadas por CAVP em `L1-core/security/run/` (exato em bytes).

---

## SHA-3 e SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementa a esponja Keccak-f[1600] em Verum puro para
resumos de comprimento fixo (`Sha3_256`, `Sha3_512`) e funções de saída extensível
(`Shake128`, `Shake256`). Cada hasher suporta `update` / `update_byte` em streaming
e compartilhamento de prefixo via `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Resumos de comprimento fixo em chamada única
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 em streaming
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Saída extensível (XOF) via SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Constantes de taxa e saída: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32),
`SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168) e
`SHAKE256_RATE` (136). Chamar `update` ou `update_byte` em uma instância de `Shake128` ou
`Shake256` após extrair com `squeeze` entra em pânico.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) é o
hash rápido moderno. Três modos a partir de uma única primitiva, compressão
em estrutura de árvore paralelizável e XOF opcional para comprimento de saída arbitrário.

### Quando escolher BLAKE3 em vez de SHA-2 {#when-to-choose-blake3-over-sha-2}

| Propriedade | BLAKE3 | SHA-2 |
|---|---|---|
| Vazão (x86 moderno + AVX-512) | 2–4 GiB/s/núcleo | 0,5–1,5 GiB/s/núcleo (com SHA-NI) |
| Vazão (ARM NEON) | 1–2 GiB/s/núcleo | ~1 GiB/s/núcleo |
| Estruturado em árvore (paralelo) | ✓ | ✗ |
| Modo hash com chave (substitui HMAC) | ✓ | precisa de invólucro HMAC |
| KDF com vinculação de contexto | ✓ (`derive_key`) | precisa de invólucro HKDF |
| Saída extensível (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| ID de suíte de cifras TLS 1.3 | ✗ | ✓ |

Use BLAKE3 para endereçamento por conteúdo, compromisso Merkle moderno e
streaming rápido. Use SHA-2 onde FIPS / NIST / TLS 1.3 exigir.

### Superfície da API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash sem chave em chamada única.
let h: [Byte; 32] = blake3(b"hello world");

// Hash com chave (modo MAC) — substitui HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF com vinculação de contexto — subchaves independentes por tag de uso.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Streaming.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — saída de comprimento arbitrário.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Três modos — separação de domínio {#three-modes-domain-separation}

Os três modos compartilham uma única função de compressão e diferem apenas
no **byte de flag** misturado ao IV:

| Modo | Construtor | Flag de domínio | Caso de uso |
|---|---|---|---|
| hash sem chave | `Blake3.new()` | (nenhuma) | endereçamento por conteúdo, resumo genérico |
| hash com chave | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; substitui HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; substitui HKDF para esquemas fixados em BLAKE3 |

A separação pelo byte de flag garante que
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` para qualquer
entrada — usar o modo errado para uma determinada chave é estruturalmente
detectável.

### Estrutura em árvore {#tree-structure}

A entrada é dividida em **blocos (chunks)** de 1024 bytes. Cada chunk processa 16
blocos de 64 bytes por meio da função de compressão e produz um chunk-CV
(valor de encadeamento) de 32 bytes. Chunk-CVs adjacentes são combinados aos pares
por meio de uma chamada de **compressão pai (parent compression)** em um parent-CV;
a árvore é balanceada com o layout canônico no estilo Bao. `finalize` percorre
a borda direita produzindo o resumo raiz de 32 bytes (ou, no modo XOF, um fluxo
indefinidamente longo).

Árvores são *paralizáveis*: chunks independentes comprimem em paralelo,
e o passo de fusão é uma dobra (fold) logarítmica.

### Implementação {#backend-dispatch}

`core.hash.crypto.blake3` usa uma única implementação em Verum puro
(`compress`) para compressão de blocos, encadeamento de chunks, fusões de pais
e extração de saída XOF. Ele não despacha para intrínsecos `verum.crypto.blake3_*`
nem para bibliotecas externas em C/SIMD.

Toda a árvore BLAKE3 e a função de compressão de sete rodadas executam
sequencialmente em aritmética `UInt32` de tempo constante, de modo que o mesmo
código em Verum puro é executado tanto no interpretador VBC quanto no backend AOT nativo.

### Constantes {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Tempo constante / canais laterais {#constant-time-side-channels}

A compressão do BLAKE3 é, por construção, livre de ramificações e acessos à memória
dependentes de dados secretos (mistura puramente aritmética em UInt32). A
implementação respeita essa propriedade; combine o ponto de *comparação da saída*
com `core.subtle.constant_time_eq` ao usar BLAKE3 como
um MAC (`keyed_hash`).

### Referência {#reference}

* Especificação BLAKE3, "BLAKE3: one function, fast everywhere",
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (informativo).

## Desempenho {#performance}

SHA-2, SHA-3/SHAKE e BLAKE3 executam por meio de suas implementações em
Verum puro sem bibliotecas externas em C ou de criptografia em hardware. Vazão
de referência representativa em Verum puro:

| Plataforma | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4,5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Use `update` em streaming para entradas que não cabem confortavelmente em
memória; a conveniência `digest` de chamada única não aloca buffers extras
além da fatia de entrada.

## Notas sobre canais laterais {#side-channel-notes}

- **Segurança de temporização.** A implementação de referência é livre de ramificações
  sobre os bytes de entrada: o laço de rodadas tem contagem fixa de iterações
  e nenhuma consulta em tabela é indexada por dados secretos (apenas operações
  bit a bit e acessos de índice fixo a H[] / K[]).

- **Extensão de comprimento.** SHA-256 e SHA-512 são hashes de Merkle-Damgård
  e, portanto, vulneráveis a ataques de extensão de comprimento se usados
  diretamente como um MAC com chave (`hash(key || message)`). Isso NÃO é um
  defeito do hash — é um erro de protocolo. Para autenticação,
  use sempre [`core.mac.hmac`](/pt-br/docs/stdlib/mac),
  que foi projetado para resistir à extensão de comprimento.

- **Resistência a colisões.** SHA-256 continua criptograficamente
  resistente a colisões; ataques públicos de pré-imagem e segunda pré-imagem
  permanecem fora de alcance. SHA-1 está obsoleto para assinaturas, mas
  continua disponível em `core.hash.legacy.sha1` para protocolos
  que o exigem (SHA-1 do Git, HMAC-SHA1 legado em TOTP, etc.).

## Relação com outros módulos {#relation-to-other-modules}

- [`core.mac.hmac`](/pt-br/docs/stdlib/mac) usa SHA-2
  como sua função de compressão.
- [`core.security.kdf.hkdf`](/pt-br/docs/stdlib/security/kdf) baseia-se em
  HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/pt-br/docs/stdlib/net/tls/) usa SHA-256/SHA-384 na
  derivação de chaves do TLS 1.3 e no hash de transcrição.

## Organização dos arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — soma de verificação não criptográfica |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — soma de verificação não criptográfica |
| `core/hash/fast/fnv.vr` | FNV-1 e FNV-1a (32 bits e 64 bits) — hash rápido não criptográfico |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32 bits e 128 bits) — hash rápido não criptográfico |
| `core/hash/fast/xxhash.vr` | XXH64 — hash rápido não criptográfico |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, compartilha `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, expõe `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (resumo sem chave, MAC com chave, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (apenas compatibilidade com formatos legados) |

Os guarda-chuvas dos módulos ficam em `core/hash/mod.vr` e `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.

## `crc32` — soma de verificação não criptográfica {#crc32-non-cryptographic-checksum}

Empacotado ao lado da família SHA-2 por ser um resumo orientado a bytes,
mas **este não é um hash criptográfico** — adversários podem
reproduzir trivialmente qualquer soma de verificação alvo. Use SHA-256 ou HMAC quando
a verificação de integridade precisar ser resistente a adulteração.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// chamada única
let digest: UInt32 = crc32(b"hello world");

// streaming
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Polinômio padrão IEEE 802.3 / RFC 1952 (gzip) 0xEDB88320 com
entrada refletida, saída refletida, pré-XOR `0xFFFFFFFF` e XOR final
`0xFFFFFFFF`. Corresponde ao `crc32` da zlib, à CLI `crc32`, ao
`binascii.crc32` do Python e ao `crc32fast.hash` do Rust.

## `crc32c` — polinômio Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Polinômio refletido `0x82F63B78` (Castagnoli). Melhores propriedades
de detecção de erros do que CRC-32/IEEE em cargas úteis de 27..127 bits
(Koopman & Chakravarty 2004). Usado pelo SCTP (RFC 4960 §6.8),
resumo de dados iSCSI (RFC 7143 §10.4.3), sistemas de arquivos ext4/btrfs/f2fs/XFS
e somas de verificação de objetos do Google Cloud Storage. Instruções de hardware
SSE4.2 / ARMv8 CRC32C podem acelerar em ~10× por trás de um intrínseco futuro.

## `xxhash` — hash rápido não criptográfico XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 de Yann Collet. O campeão de velocidade não criptográfico: ~3 GB/s em
Verum puro (acumulador paralelo de 4 vias para entradas ≥ 32 bytes;
seed + PRIME64_5 para entradas menores; avalanche final de 3 rodadas).
A saída em streaming sempre é igual à de chamada única — o caminho
`update` / `finalize` armazena as caudas no buffer de maneira idêntica.

Usado pela integridade de arquivos blob do Facebook RocksDB, somas de verificação
de conteúdo do formato de quadros LZ4, hashing de colunas analíticas do ClickHouse,
Redis rax e Ceph. **Não** é criptográfico — entradas adversariais colidem
trivialmente.

## `murmur3` — MurmurHash3 (32 bits + 128 bits) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Compatível em formato binário com o
Murmur3Partitioner do Cassandra, Guava `Hashing.murmur3_*`, particionamento
do Apache Spark, Apache Commons Codec e `fastmurmur3` do Rust. Duas
variantes — 32 bits para tabelas hash e 128 bits (variante x64) quando
colisões do paradoxo do aniversário em grande escala importam.

A mesma ressalva de "não criptográfico" do XXH64 — apenas para chaves de
partição, impressões digitais de BloomFilter e deduplicação. Use SHA-256
ou HMAC contra pares não confiáveis.

## `fnv` — FNV-1 e FNV-1a (32 bits + 64 bits) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Hashes não criptográficos Fowler–Noll–Vo sem tabelas de consulta e com
sobrecarga mínima de inicialização, adequados para chaves curtas e alvos compactos.
Prefira `fnv1a_*` (XOR seguido de multiplicação) em vez de `fnv1_*`, a menos
que um formato de transmissão exija especificamente FNV-1.

## Referências {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — SHA-2 informativo
- [Vetores de teste NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
