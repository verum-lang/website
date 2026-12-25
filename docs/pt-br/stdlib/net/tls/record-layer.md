---
sidebar_position: 5
title: Camada de registro TLS 1.3 (RFC 8446 §5)
description: Enquadramento de texto simples externo, preenchimento de texto simples interno, selagem/abertura AEAD e monotonicidade do contador de sequência.
locale: "pt-br"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/pt-br/docs/stdlib/net/tls/record-layer"
---

# Camada de registro TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa o encapsulamento de registros que fica
entre a emissão de mensagens de handshake e a rede. Ele possui dois
portadores:

- **TLSPlaintext** — registros anteriores à criptografia (handshake inicial,
  `ChangeCipherSpec` fictício para compatibilidade com middleboxes).
- **TLSCiphertext** — registros selados por AEAD após a instalação das chaves.

## Registro externo (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, um dentre {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Pontos de código de `ContentType` (`core.net.tls13.record.content_type`):

| Código | Nome | Uso |
|:---:|------|-----|
| 0 | `Invalid` | Nunca escrito; rejeitado ao receber |
| 20 | `ChangeCipherSpec` | Fictício legado, compatibilidade com middleboxes (§D.4) |
| 21 | `Alert` | Alertas de aviso/fatais (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Tipo externo de todos os registros criptografados |
| outro | `Unknown(UInt8)` | Ponto de código de rede não reconhecido |

Constantes: `legacy_record_version` é sempre `0x0303` na rede
(a sentinela do TLS 1.2 — a versão real é negociada por meio de
`supported_versions`).

Limites de comprimento de fragmento em `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) e `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rejeita fragmentos maiores que
`MAX_PLAINTEXT_SIZE` com `RecordEncodeError.FragmentTooLarge(Int)`.
Os campos de `TlsPlaintext` são `public(in core.net)`, portanto registros em
texto simples são construídos pelas camadas de handshake e sessão dentro de `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Layout exato em bytes para um registro de Handshake vazio:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  tipo ver. legada comp. = 0
```

Consulte [`tls_plaintext_encode_kat`](#references).

## Texto simples interno (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Após a instalação das chaves, a rede transporta texto cifrado; o blob
interno descriptografado tem este formato:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← tipo real
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

O `ContentType` *externo* é sempre `ApplicationData` (23), independentemente
do tipo interno. Após a descriptografia, `parse_inner_plaintext` varre os
bytes zero finais de trás para frente para encontrar o byte `ContentType` real:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Condições de rejeição (`RecordDecodeError` em `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — blob vazio ou composto apenas por zeros
  (nada além de preenchimento; não existe byte de tipo de conteúdo diferente de zero).
- **`RecordDecodeError.InvalidInnerType`** — variante de erro reservada para quando o
  tipo de conteúdo interno decodificado é `ContentType.Invalid` (`0`).

Consulte [`inner_plaintext_roundtrip`](#references).

## Selagem / abertura AEAD (§5.2) {#aead-seal-open-5-2}

O `AeadState` por direção mantém a chave de tráfego, o IV estático e o
contador de sequência monotonicamente crescente (os campos são privados;
construa com `AeadState.new(kind, key, iv)` e inspecione o contador com `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce por registro (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` sofre XOR em ordem de bytes big-endian nos *últimos 8 bytes* de `iv`; os
primeiros 4 bytes de `iv` passam sem alteração.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Retorna `Tls13RecordError.SequenceOverflow` se `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Constrói o texto simples interno (`content || content_type || zeros[padding_len]`).
   Rejeita com `Tls13RecordError.PlaintextTooLarge(inner.len())` se
   `inner.len() > MAX_PLAINTEXT_SIZE` (um registro sem preenchimento comporta, portanto,
   no máximo `MAX_PLAINTEXT_SIZE - 1` bytes de conteúdo).
3. Calcula AAD = cabeçalho externo de 5 bytes `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`,
   onde `ct_len = inner.len() + tag_len`.
4. Calcula o nonce conforme acima e sela `inner` com `(key, nonce, aad)`.
5. Incrementa `seq += 1` e emite o cabeçalho externo + texto cifrado.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Rejeita com `SequenceOverflow` se `seq >= 0xFFFFFFFFFFFFFFFF_u64` e com
   `CiphertextTooShort` se `record.len() < 5 + tag_len`.
2. Exige o tipo externo `ApplicationData` (caso contrário, `BadContentType`). Verifica se
   o comprimento do cabeçalho de 16 bits `ct_len <= MAX_CIPHERTEXT_SIZE` e
   `record.len() == 5 + ct_len` (caso contrário, `CiphertextTooShort`).
3. Deriva o nonce a partir do IV estático e do número de sequência atual, e
   autentica o texto cifrado com o cabeçalho externo de 5 bytes como AAD. Uma tag
   inválida ou chave incorreta retorna `Tls13RecordError.AeadFailure` e deixa `seq`
   inalterado.
4. Após o sucesso da autenticação, incrementa `seq += 1` e analisa o tipo de
   conteúdo interno e a carga útil. Um texto simples interno malformado retorna
   `Tls13RecordError.InnerPlaintextMalformed` após o incremento.

O contrato de monotonicidade do contador de sequência é verificado em
[`v8_aead_seq_theorem`](#references).

## Catálogo de erros {#error-catalogue}

Importe (`mount`) `Tls13RecordError` de `core.net.tls13` (ou `core.net.tls13.record`) para
tratar falhas da camada de registro:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — o contador de sequência atingiu o máximo de `UInt64` (`2⁶⁴ − 1`);
  o chamador deve renovar as chaves ou encerrar a conexão.
- `AeadFailure` — a verificação da tag falhou, o comprimento da chave não correspondeu a `AeadKind`,
  ou a família de cifra não é suportada para selagem/abertura. Tanto os casos de adulteração quanto
  os de chave incorreta são cobertos em [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — o comprimento do texto simples interno excedeu
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — registro menor que `5 + tag_len`, campo de comprimento acima de
  `MAX_CIPHERTEXT_SIZE`, ou divergência entre o comprimento externo e o comprimento do buffer.
- `BadContentType` — o tipo do registro externo recebido ≠ `ApplicationData`
  após a instalação das chaves.
- `InnerPlaintextMalformed` — a carga útil autenticada não continha um `ContentType`
  interno válido.

## Famílias de cifra AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // chave 16, tag 16 — obrigatório §9.1
    | Aes256Gcm                  // chave 32, tag 16 — recomendado §9.1
    | ChaCha20Poly1305           // chave 32, tag 16 — obrigatório §9.1
    | Aes128Ccm                  // chave 16, tag 16 — analisado, não negociado
    | Aes128Ccm8                 // chave 16, tag 8  — analisado, não negociado
    | Unknown;
```

`AeadKind` expõe `key_len()`, `iv_len()` (sempre `12`) e `tag_len()`
(`8` para `Aes128Ccm8`, `16` nos demais casos); consulte [`aead_kind_sizes`](#references).
`AeadState.seal` e `AeadState.open` implementam `Aes128Gcm`, `Aes256Gcm` e
`ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` e `Unknown` são analisados para
diagnósticos de suítes de cifras e retornam `Tls13RecordError.AeadFailure` se passados para
`seal` ou `open`.

## Fragmentação (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` fornece dois auxiliares:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  divide `data` em blocos de até `MAX_PLAINTEXT_SIZE` bytes e sela cada um
  com preenchimento zero (uma fatia vazia emite zero bytes e não avança
  `seq`). Observe que `AeadState.seal` verifica `inner.len() <= MAX_PLAINTEXT_SIZE`
  após anexar o `ContentType` interno de 1 byte, portanto um único registro sem
  preenchimento comporta até `MAX_PLAINTEXT_SIZE - 1` bytes de conteúdo; blocos com
  todos os `MAX_PLAINTEXT_SIZE` bytes disparam `PlaintextTooLarge`.
- `HandshakeReassembler` — armazena cargas úteis de registros `Handshake` abertos via
  `push(&mut self, bytes: &[Byte])`, informa o comprimento em buffer com
  `buffered(&self) -> Int` e drena mensagens de handshake completas com enquadramento
  de 4 bytes (1 byte de tipo + comprimento big-endian de 24 bits + corpo) com
  `take_next(&mut self) -> Maybe<List<Byte>>`.

Consulte [`fragment_reassembler`](#references) e
[`seal_all_fragmenting`](#references).

## Referências {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
