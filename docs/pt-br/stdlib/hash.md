---
sidebar_position: 6
title: "hash — resumos, agrupados por garantia"
description: "checksum / fast / crypto / legacy. Os quatro não são intercambiáveis, e a linha mount declara em qual deles você confia."
status: partial
status_detail: "Implementações em Verum puro nos submódulos checksum, fast, crypto e legacy são cobertas sob o interpretador em core-tests/hash/{checksum,fast,legacy,crypto} com vetores de respostas conhecidas de IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE e BLAKE3; a paridade AOT nativa em consumidores de arrays fixos permanece acompanhada."
locale: "pt-br"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/pt-br/docs/stdlib/hash"
---

# `core.hash` — funções hash, agrupadas pela garantia que oferecem {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5 (`byte-primitive`) — Resumos de bytes em Verum puro sem dependências de plataforma ou syscalls**

Uma função hash é escolhida pela propriedade de que você precisa, e as quatro
propriedades abaixo **não** são intercambiáveis. `core.hash` é dividido por
garantia — não por família de algoritmo ou época — para que a linha `mount`
no ponto de chamada declare aquilo em que o chamador confia, e uma substituição
insegura fique visível na revisão de código sem abrir a implementação.

## Escolhendo uma família de hash {#choosing-a-hash-family}

| Submódulo | Garantia | Usar para | Nunca usar para |
|---|---|---|---|
| `core.hash.checksum` | Detecta corrupção acidental | Integridade na transmissão e armazenamento contra ruído | Qualquer coisa que um adversário possa manipular |
| `core.hash.fast` | Rápido, bem distribuído, não criptográfico | Tabelas hash, esboços, sharding, chaves de cache | Endereçamento por conteúdo, deduplicação, assinaturas |
| `core.hash.crypto` | Resistente a colisões e pré-imagem | Compromissos, assinaturas, derivação de chaves, endereçamento por conteúdo | — |
| `core.hash.legacy` | Criptográfico por projeto, quebrado na prática | Apenas onde um protocolo de rede exigir exatamente esse resumo | Qualquer propriedade de segurança |
| [`core.mac`](/pt-br/docs/stdlib/mac) | Autenticação de mensagens com chave | Verificar autenticidade e integridade com uma chave secreta (HMAC, Poly1305, SipHash) | Endereçamento por conteúdo sem chave ou somas de verificação |

## Início rápido {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

Somas de verificação (checksums) detectam inversões de bits, gravações truncadas e corrupção de mídia.
Elas não oferecem nenhuma propriedade de segurança: calcular uma segunda entrada com o
mesmo CRC é álgebra linear simples. Use apenas quando o modelo de ameaças
for ruído acidental.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Polinômio refletido padrão `0xEDB88320` (`POLY`) com pré-XOR
`0xFFFFFFFF` e XOR final `0xFFFFFFFF`, compatível com zlib, gzip e PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Uso único (one-shot)
let digest: UInt32 = crc32(b"hello world");

// Streaming com peek não destrutivo e continuação
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Continuar a partir de um resumo finalizado anteriormente
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Item | Assinatura | Notas |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Polinômio refletido IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Inicializa o estado pré-XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Semeia o estado interno bruto (pré-XOR final) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Absorve bytes no CRC em andamento |
| `Crc32.peek` | `fn(&self) -> UInt32` | Retorna o valor finalizado com XOR sem consumir o acumulador |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Retorna o resumo final de 32 bits (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | CRC-32 de uso único |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Retoma a partir de um valor CRC-32 finalizado anteriormente |

### `crc32c` — polinômio de Castagnoli {#crc32c-castagnoli-polynomial}

Polinômio refletido `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Oferece
detecção de erros por distância de Hamming mais forte do que o CRC-32 IEEE em quadros
curtos; usado por SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS
e somas de verificação de objetos em nuvem.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Item | Assinatura | Notas |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Polinômio refletido de Castagnoli |
| `Crc32c.new` | `fn() -> Crc32c` | Inicializa o estado pré-XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Semeia o estado interno bruto (pré-XOR final) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Absorve bytes |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Inspeciona de forma não destrutiva a soma de verificação finalizada em andamento |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Finalização sem consumo |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Finalização com consumo |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | CRC-32C de uso único |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Retoma a partir de um valor CRC-32C finalizado anteriormente |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Hashes rápidos, sem chave e não criptográficos para tabelas hash, esboços de
cardinalidade, sharding e chaves de cache.

:::warning{title="Risco de inundação de hash (hash-flooding)"}
Como esses hashes não possuem chave e são públicos, um adversário que controle
as chaves pode provocar colisões deliberadas e degradar buscas em tabelas hash
para tempo linear. Em fronteiras não confiáveis, use chave no hash com
[`core.mac.hmac`](/pt-br/docs/stdlib/mac) ou semente obtida de
[`core.random.secure`](/pt-br/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Hash de 64 bits de Yann Collet usando um acumulador de 4 pistas para entradas de
pelo menos 32 bytes e um finalizador de avalanche de 3 rodadas. Os caminhos de
streaming e de uso único produzem resumos idênticos.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32 bits e 128 bits x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Compatível em formato com `Murmur3Partitioner` do Cassandra, Guava e particionamento
do Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` armazena `high: UInt64` e `low: UInt64`, acessíveis
por meio de `high(&self) -> UInt64` e `low(&self) -> UInt64`, e implementa
`Clone`, `PartialEq`, `Eq` e `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` e
`Fnv1a64` implementam `Default`, `Clone`, `PartialEq`, `Eq` e `Debug`;
`XxHash64` implementa `Default` (semente `0`), `Clone` e `Debug`.

### `fnv` — FNV-1 e FNV-1a (32 bits e 64 bits) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Hashes Fowler–Noll–Vo sem tabelas e com estado mínimo, adequados para chaves
curtas. Prefira FNV-1a (XOR seguido de multiplicação) em vez de FNV-1, a menos que
um formato de rede exija especificamente FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Item | Assinatura | Notas |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Constantes `UInt32` (`0x811C9DC5`, `0x01000193`) | Base e primo padrão do FNV de 32 bits |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Constantes `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Base e primo padrão do FNV de 64 bits |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | FNV-1 / FNV-1a de 32 bits de uso único |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | FNV-1 / FNV-1a de 64 bits de uso único |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Hashers FNV-1a em streaming |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Criptograficamente quebrado quanto à resistência a colisões"}
A resistência a colisões do SHA-1 está quebrada na prática (incluindo colisões com
prefixo escolhido). Nunca use `core.hash.legacy.sha1` para assinaturas digitais,
certificados, compromissos ou deduplicação endereçada por conteúdo. Use-o
apenas onde um protocolo de transmissão externo exigir bytes SHA-1 (como o
handshake `Sec-WebSocket-Accept` de WebSocket na RFC 6455 ou interoperabilidade
com objetos Git legados).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Item | Assinatura | Notas |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Tamanho do resumo de 160 bits |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Tamanho do bloco de 512 bits |
| `Sha1.new` | `fn() -> Sha1` | Cria um novo estado de streaming (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Clona o estado intermediário de streaming para compartilhamento de prefixo |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Absorve bytes de entrada |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Consome o estado e retorna o resumo de 20 bytes |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | SHA-1 de uso único |

## `core.hash.crypto` — os resumos resistentes a colisões {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Escopo de verificação por backend"}
Sob o interpretador VBC, `core-tests/hash/{checksum,fast,legacy,crypto}`
verificam CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 e BLAKE3 (sem chave, árvore
multibloco, MAC com chave, KDF e XOF) em relação a vetores de referência.

Isso não estabelece certificação CAVP completa nem paridade AOT nativa em
todos os consumidores; consumidores nativos de arrays fixos mantêm
[limites de armazenamento e fluxo de controle](/pt-br/docs/architecture/codegen#storage-of-array-call-results).
Valide cada algoritmo e backend alvo separadamente.
:::

Três famílias de hash resistentes a colisões são fornecidas em Verum puro usando
aritmética inteira sem desvios e sem dependências externas em C:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Padrão
  para TLS 1.3, assinaturas e resumos de transmissão comuns.
- **SHA-3 e SHAKE** (`sha3`) — esponja Keccak-f[1600] da FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Usada por
  esquemas pós-quânticos (ML-KEM, ML-DSA, SLH-DSA) e cargas de trabalho XOF.
- **BLAKE3** (`blake3`) — hash rápido estruturado em árvore com modos sem chave,
  MAC com chave, KDF vinculado a contexto e XOF.

| Algoritmo | Bloco / taxa | Saída | Uso típico |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Padrão HKDF do TLS 1.3, assinaturas, IDs de entrada Rekor |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash interno do Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 B (taxa) | 32 B | Resumo de esponja FIPS 202, cronogramas de chaves pós-quânticas |
| SHA3-512 | 72 B (taxa) | 64 B | Resumo de esponja larga FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (taxa) | Arbitrária (XOF) | Expansão de matrizes e sementes ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / arbitrária (XOF) | Endereçamento por conteúdo, compromissos Merkle, streaming rápido |

### Superfície da API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Estado em streaming
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork copia as palavras de encadeamento, contagem de bytes e bloco parcial para compartilhamento de prefixo
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Uso único
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Módulo | Constantes | Métodos em streaming | Uso único / auxiliares |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, livre `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, livre `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, livre `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` reutiliza os auxiliares internos `compress_words_buf` e
`compress_words_slice` de `core.hash.crypto.sha512` com os valores iniciais
da FIPS 180-4 §5.3.4 e trunca a saída para 48 bytes.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Vetores de teste padrão SHA-2 {#standard-sha-2-test-vectors}

Saídas esperadas de referência da FIPS 180-4 para autoverificação (não é uma declaração de
certificação CAVP completa em todos os backends):

| Entrada | Saída SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

---

## SHA-3 e SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementa a esponja Keccak-f[1600] em Verum
puro para resumos de comprimento fixo (`Sha3_256`, `Sha3_512`) e
funções de saída extensível (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Resumos de comprimento fixo de uso único (array ou List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 em streaming
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Saída extensível (XOF) via SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// XOF de uso único
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Tipo / Função | API | Notas |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Taxa `SHA3_256_RATE` (136 B), saída `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Mesma superfície com saída `[Byte; 64]` | Taxa `SHA3_512_RATE` (72 B), saída `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Taxas `SHAKE128_RATE` (168 B) e `SHAKE256_RATE` (136 B) |
| Atalhos livres | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Invólucros em nível de módulo sobre `.digest` e `.xof` |

Chamar `update` ou `update_byte` em uma instância de `Shake128` ou `Shake256`
após o início da extração (`squeeze`) entra em pânico.

---

## BLAKE3 {#blake3}

BLAKE3 fornece uma única primitiva de compressão estruturada em árvore de 7 rodadas
que oferece suporte a três modos com separação de domínio (resumo sem chave, MAC com chave
e KDF vinculado a contexto), além de saída XOF de comprimento arbitrário.

### Escolhendo BLAKE3 vs. SHA-2 {#choosing-blake3-vs-sha-2}

| Propriedade | BLAKE3 | SHA-2 |
|---|---|---|
| Compressão estruturada em árvore | Sim | Não |
| Modo MAC com chave nativo | Sim (`blake3_keyed`) | Requer invólucro HMAC |
| KDF vinculado a contexto nativo | Sim (`blake3_derive_key`) | Requer invólucro HKDF |
| Saída extensível (XOF) | Sim (`finalize_xof`) | Não |
| Suítes de cifras FIPS 180-4 / TLS 1.3 | Não | Sim |

### Superfície da API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash sem chave de uso único
let h: [Byte; 32] = blake3(b"hello world");

// Hash com chave (modo MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF vinculado a contexto
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Streaming
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — saída de comprimento arbitrário em uma fatia ou em uma List<Byte> recém-alocada
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Modo | Construtor | Separação de domínio | Caso de uso |
|---|---|---|---|
| Resumo sem chave | `Blake3.new()` | IV padrão | Endereçamento por conteúdo, árvores de Merkle, resumo genérico |
| MAC com chave | `Blake3.new_keyed(key: &[Byte; 32])` | Flag `KEYED_HASH` | Tags autenticadas |
| Derivação de chave | `Blake3.new_derive_key(context: &Text)` | Flags `DERIVE_KEY_*` | Subchaves independentes por string de contexto |

Constantes: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. A função de compressão de baixo nível também é exposta como
`compress_reference`.

### Implementação {#backend-dispatch}

`core.hash.crypto.blake3` executa uma única implementação sequencial em Verum
puro sobre blocos de 1024 bytes e mesclagens balanceadas de nós pais usando
aritmética `UInt32` em tempo constante. O mesmo código em Verum puro executa
tanto sob o interpretador VBC quanto sob o backend nativo AOT sem
dependências externas de bibliotecas C ou SIMD.

### Notas sobre canais laterais {#side-channel-notes}

- **Verificação de tag MAC:** Ao usar `blake3_keyed` como um MAC, compare
  sempre as tags com
  [`core.subtle.constant_time.constant_time_eq`](/pt-br/docs/stdlib/subtle),
  nunca com `==`.
- **Extensão de comprimento:** SHA-256 e SHA-512 são hashes Merkle–Damgård
  e são vulneráveis a extensão de comprimento se usados incorretamente como
  `hash(key || msg)`. Use sempre [`core.mac.hmac`](/pt-br/docs/stdlib/mac)
  para autenticação SHA-2 com chave. (SHA-3, SHAKE e BLAKE3 são imunes a
  extensão de comprimento por construção.)

## Status e organização de arquivos {#status-file-layout}

| Arquivo | Status | Papel |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — Soma de verificação CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — Soma de verificação CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 e FNV-1a (32 bits e 64 bits, uso único e streaming) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32 bits e 128 bits x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — Hash rápido não criptográfico XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, compartilha `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, expõe `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (sem chave, com chave, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (apenas compatibilidade com protocolos legados) |

## Veja também {#see-also}

- [`core.mac`](/pt-br/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} com chave e Poly1305
- [`core.subtle`](/pt-br/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` e zeragem volátil
- [`core.security.kdf`](/pt-br/docs/stdlib/security/kdf) — derivação de chaves HKDF, PBKDF2 e Argon2id
- [`core.random`](/pt-br/docs/stdlib/random) — geradores CSPRNG e PRNG com semente
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) e [especificação do BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
