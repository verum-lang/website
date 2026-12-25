---
sidebar_position: 4
title: "Criptografia QUIC (RFC 9001)"
description: "Derivação de segredo inicial, selagem/abertura AEAD por pacote, proteção de cabeçalho, tag de integridade Retry e atualização de chaves."
locale: "pt-br"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/pt-br/docs/stdlib/net/quic/crypto"
---

# Criptografia QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

O escalonamento de chaves do QUIC v1 deriva chaves distintas para cada direção
de tráfego. As operações de pacote aceitam um valor opaco `QuicSpaceKeys`.

## Derivação de segredo inicial (§5.2) {#initial-secret-derivation-5-2}

O CID de destino do cliente inicializa o escalonamento de chaves Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Resposta conhecida da RFC 9001 §A.1 para DCID de cliente `0x8394c8f03e515708`:

| Saída | Esperado |
|-------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` aceita o ID de conexão de destino original do
Initial do cliente. Chame `client_packet_keys()` sobre o resultado para pacotes
enviados pelo cliente, ou `server_packet_keys()` para pacotes enviados pelo
servidor. Ambos os métodos retornam `Result<QuicSpaceKeys, QuicKeyError>`.

Consulte [`rfc9001_initial_secret_kat`](#references) e
[`initial_salt_label_kat`](#references).

## AEAD por pacote (§5.3) {#per-packet-aead-5-3}

A conexão usa AES-128-GCM para pacotes Initial. Para tráfego de handshake e
de aplicação, `derive_space_keys(secret, suite)` recebe um `TrafficSecret` TLS
e seu `AeadKind` negociado. Ele oferece suporte a AES-128-GCM, AES-256-GCM e
ChaCha20-Poly1305. Outras suítes retornam `QuicKeyError.UnsupportedAlgorithm`.

Após cada pacote recebido, a bomba de conexão instala quaisquer chaves Handshake
disponibilizadas pelo TLS antes de abrir o próximo pacote no mesmo datagrama.
O cliente envia com o segredo de tráfego de handshake do cliente e o servidor
envia com o segredo de tráfego de handshake do servidor.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = últimos 16 bytes de ciphertext
```

O contador de sequência é estritamente monotonicamente crescente — toda
operação `seal` / `open` bem-sucedida incrementa o contador `next-PN` do
espaço em exatamente um (teorema V8, [`v8_aead_seq_theorem`](#references)).
Cruzar fronteiras de PN entre espaços de PN não os vincula entre si: Initial,
Handshake e Application são independentes (teorema V4,
[`v4_pn_monotonic_theorem`](#references)).

## Proteção de cabeçalho (§5.4) {#header-protection-5-4}

Após selar a carga útil, o QUIC protege o primeiro byte e os bytes do número de
pacote com uma máscara derivada da amostra do texto cifrado:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bytes)
mask   = primeiros 5 bytes de:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — suíte AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — suíte ChaCha20
```

Bits aplicados:

- **Primeiro byte:** os 4 bits inferiores (cabeçalho longo) ou os 5 bits
  inferiores (cabeçalho curto) passam por XOR com `mask[0]`.
- **Bytes do número de pacote:** cada byte no campo PN passa por XOR com
  `mask[1 + i]`.

A variante de chave HP é codificada como `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])` ou `HpKey.ChaCha20Block([Byte;32])` — construída
no momento da derivação de chaves com base na família AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KATs:

- [`hp_mask_aes_roundtrip`](#references) — máscaras AES-128 / AES-256
  determinísticas + aplicação é inversa de XOR + restrição do primeiro byte
  (0x0F longo, 0x1F curto).
- [`rfc9001_chacha20_hp_kat`](#references) — derivação de HP ChaCha20.

## Tag de integridade Retry (§5.8) {#retry-integrity-tag-5-8}

O pacote Retry não transporta carga útil criptografada; seus 16 bytes finais
autenticam todo o cabeçalho Retry mais o DCID original:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Constantes fixas:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Passe o ID de destino original prefixado pelo comprimento e os bytes recebidos
do Retry que precedem a tag como uma única fatia para
`compute_retry_integrity_tag(pseudo)`, que retorna diretamente a tag
`[Byte; 16]`. `verify_retry_integrity_tag(pseudo, &wire_tag)` retorna `Bool`
após verificar a tag de 16 bytes.

Na camada de conexão (`core.net.quic.connection_sm.retry`), chame
`accept_retry(wire, original_dcid, client_scid)` com o pacote inteiro recebido.
Ela retorna `Result<RetryAcceptOutcome, RetryError>`, verificando o ID de
destino e autenticando os bytes do cabeçalho original, incluindo os quatro
bits inferiores do primeiro byte. Em caso de sucesso, `into_parts()` retorna
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — o ID de origem do
servidor, o token de retry, as chaves de escrita do cliente e as chaves de
escrita do servidor. Use esse ID como destino para o próximo Initial. Os
manipuladores de chave opacos dão suporte à proteção de pacotes QUIC em suas
respectivas direções. [RFC 9001 Apêndice A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Atualização de chaves (§6) {#key-update-6}

A RFC 9001 §6 rotaciona as chaves de tráfego 1-RTT por meio da cadeia de
segredos de tráfego de aplicação do TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
retorna `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` contendo o
próximo segredo de tráfego direcional, a chave de pacote e o IV. As chaves de
pacote retornadas preservam a chave de proteção de cabeçalho. O bit Key Phase
de um cabeçalho curto distingue gerações sucessivas. O remetente pode iniciar
outra atualização depois que um ACK confirmar um pacote da geração atual.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Remontagem do fluxo CRYPTO {#crypto-stream-reassembly}

Cada nível de criptografia possui um `CryptoStream` separado em
`core.net.quic.connection_sm.handshake_driver`. Seu método
`insert(offset, bytes)` retorna um resultado. Ele armazena em buffer
intervalos fora de ordem, une intervalos adjacentes e aceita retransmissões
correspondentes. Sobreposições conflitantes no buffer e deslocamentos além do
limite de fluxo de 62 bits retornam `TlsError.IllegalParameter`. Bytes abaixo
do cursor de leitura já foram entregues. `drain_readable()` retorna o prefixo
contíguo, e `reserve_outbound(n)` reserva um intervalo verificado para bytes de
saída.

O driver de handshake aguarda o cabeçalho e o corpo completos do handshake TLS
antes de avançar o estado TLS. `completion()` toma por empréstimo o resultado
concluído do handshake do cliente ou do servidor. A bomba deriva as chaves de
envio e recebimento da aplicação de acordo com o papel da extremidade.

## Referências {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
