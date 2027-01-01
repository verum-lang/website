---
sidebar_position: 4
title: "Criptografia QUIC (RFC 9001)"
description: "Derivação de segredo inicial, selagem e abertura AEAD por pacote, proteção de cabeçalho, tag de integridade Retry, atualização de chaves e remontagem de CRYPTO."
status: partial
status_detail: "Rótulos criptográficos QUIC, derivação de chaves Initial, proteção de cabeçalho, tag de integridade Retry, atualização de chaves e remontagem do fluxo CRYPTO possuem cobertura parcial de conformidade no interpretador em core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead permanece não verificada."
locale: "pt-br"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/pt-br/docs/stdlib/net/quic/crypto"
---

# Criptografia QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` e `core.net.quic.connection_sm.keys` derivam chaves
distintas de proteção de pacote e de proteção de cabeçalho para cada nível de
criptografia e direção de tráfego, expostas por meio do handle opaco
`QuicSpaceKeys`.

## Início rápido {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Deriva chaves Initial de cliente e servidor do QUIC v1 a partir do DCID da RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Calcula e verifica uma tag de integridade Retry e rejeita uma adulteração de 1 bit.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Derivação de segredo inicial (§5.2) {#initial-secret-derivation-5-2}

O ID de conexão de destino original do cliente semeia o escalonamento de chaves
Initial do QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vetor de teste da RFC 9001 §A.1 para o DCID de cliente `0x8394c8f03e515708`:

| Saída | Hex esperado |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` aceita o DCID original e retorna
`Result<InitialSecrets, HkdfError>`; chame `client_packet_keys()` ou
`server_packet_keys()` no `InitialSecrets` desempacotado para obter
`Result<QuicSpaceKeys, QuicKeyError>` direcional.

## AEAD por pacote (§5.3) {#per-packet-aead-5-3}

Pacotes Initial sempre usam `AES-128-GCM`. Para tráfego Handshake e 1-RTT,
`derive_space_keys(&secret, &suite)` recebe por empréstimo um `&TrafficSecret` do TLS 1.3 e um
`&AeadKind` negociado, dando suporte a `Aes128Gcm`, `Aes256Gcm` e
`ChaCha20Poly1305` (outros algoritmos retornam
`QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = bytes de cabeçalho em texto claro (até o campo de número do pacote inclusive)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = 16 bytes finais de ciphertext
```

Após cada pacote de entrada, a bomba de conexão instala chaves Handshake
recém-disponíveis antes de processar pacotes coalescidos subsequentes no mesmo
datagrama. Espaços de números de pacote (`Initial`, `Handshake`, `Application`)
mantêm números de sequência estritamente independentes e monotonicamente
crescentes.

## Proteção de cabeçalho (§5.4) {#header-protection-5-4}

Após a selagem AEAD, o QUIC mascara o primeiro byte do cabeçalho e os bytes do
número do pacote usando uma máscara de 5 bytes derivada de uma amostra de
texto cifrado de 16 bytes:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 bytes
mask   = primeiros 5 bytes de:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // suítes AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // suíte ChaCha20
```

- **Primeiro byte**: os 4 bits inferiores (`0x0F`, cabeçalho longo) ou os 5 bits inferiores (`0x1F`, cabeçalho curto) sofrem XOR com `mask[0]`.
- **Bytes do número do pacote**: cada byte em `pn_offset + i` sofre XOR com `mask[1 + i]`.

`HpKey` carrega `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` ou
`ChaCha20Block([Byte; 32])`:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Aplicar a máscara XOR uma segunda vez restaura o cabeçalho
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Tag de integridade Retry (§5.8) {#retry-integrity-tag-5-8}

Os 16 bytes finais de um pacote Retry autenticam o DCID original e o cabeçalho
Retry usando constantes fixas AES-128-GCM da RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` retorna `[Byte; 16]`, e
`verify_retry_integrity_tag(pseudo, &wire_tag)` retorna `Bool`. Na camada de
conexão, `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`
valida o CID de destino e a tag e retorna
`Result<RetryAcceptOutcome, RetryError>`, cujo `into_parts()` produz
`(server_scid, retry_token, client_keys, server_keys)`.

## Atualização de chaves (§6) {#key-update-6}

As chaves de tráfego 1-RTT rotacionam por meio da cadeia de segredos de
aplicação do TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
recebe por empréstimo `&TrafficSecret` e `&QuicSpaceKeys`, retornando
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` enquanto preserva a
chave de proteção de cabeçalho. `core.net.quic.key_update.KeyUpdateSm` rastreia
`KeyPhaseUsage`, limites de confidencialidade e limites de integridade conforme
RFC 9001 §6.6.

## Remontagem do fluxo `CRYPTO` {#crypto-stream-reassembly}

Cada nível de criptografia mantém um `CryptoStream` independente em
`core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` coloca
intervalos fora de ordem em buffer, mescla segmentos contíguos, tolera
retransmissões idênticas e rejeita bytes conflitantes em buffer ou deslocamentos
além do limite de 62 bits com `TlsError.IllegalParameter`. `drain_readable()`
produz bytes contíguos para a análise do handshake TLS, e
`reserve_outbound(n)` aloca deslocamentos de saída verificados.

## Veja também {#see-also}

- [Visão geral de `core.net.quic`](/pt-br/docs/stdlib/net/quic/) — mapa de módulos e status.
- [Escalonamento de chaves TLS 1.3](/pt-br/docs/stdlib/net/tls/keyschedule) — entradas `TrafficSecret` para derivação de chaves QUIC.
- [Pacotes QUIC](/pt-br/docs/stdlib/net/quic/packets) — como AEAD e proteção de cabeçalho encapsulam cabeçalhos longos e curtos.
