---
sidebar_position: 8
title: "subtle — operações em tempo constante, zeragem"
description: "Operações definidas pelo que a máquina NÃO deve fazer — revelar temporização ou elidir uma limpeza de memória."
status: partial
locale: "pt-br"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/pt-br/docs/stdlib/subtle"
---

# `core.subtle` — operações definidas pelo que NÃO deve acontecer {#core-subtle-operations-defined-by-what-must-not-happen}

Código comum é especificado pelo valor que computa. As operações
aqui são especificadas pelo que **não** deve acontecer enquanto são computadas —
razão pela qual uma reescrita aparentemente óbvia as destrói silenciosamente.

* `constant_time` — comparação e seleção cuja temporização não
  depende de dados secretos. `==` em duas sequências de bytes encerra na primeira
  diferença, de modo que seu tempo de execução revela o comprimento do prefixo
  correto: o suficiente para forjar uma tag MAC byte a byte.
* `zeroize` — limpezas que sobrevivem à otimização. Um compilador pode remover uma
  escrita na memória que nunca mais será lida, o que é exatamente o formato
  de apagar uma chave antes de liberar memória.

A aleatoriedade vive em [`core.random`](/pt-br/docs/stdlib/random), onde a
escolha entre um CSPRNG (`core.random.secure`) e um gerador
reproduzível (`core.random.deterministic`) é feita explicitamente na linha `mount`.

Duas pequenas primitivas de que todo programa criptográfico precisa vivem aqui — usar
a alternativa ingênua (um `==` comum ou uma limpeza simples que a eliminação de
escrita morta remove) passa nos testes comuns enquanto vaza segredos em produção.

## Por que essas duas? {#why-these-two}

| Necessidade | Alternativa ingênua que falha | O que usar |
|---|---|---|
| Comparar uma fatia de bytes secreta com outra fornecida pelo usuário | `==` | [`constant_time_eq`](#constant-time-equality) |
| Limpar bytes secretos ou `Text` da memória antes do descarte | `= 0` / `memset` simples | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

O tema: cada alternativa parece correta, roda nos testes, mas vaza
segredos em produção quando submetida a ataques práticos.

---

## Igualdade em tempo constante {#constant-time-equality}

### O problema {#the-problem}

Suponha que você esteja verificando uma tag HMAC anexada a uma requisição. A
verificação ingênua:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Em CPUs modernas, `==` em fatias de bytes faz curto-circuito na primeira
divergência. O tempo que essa função leva é proporcional ao
comprimento do prefixo correspondente:

- 0 bytes correspondentes → ~1 ns.
- 1 byte correspondente → ~2 ns.
- 2 bytes correspondentes → ~3 ns.
- ...

Um invasor medindo o tempo de resposta em muitas sondagens descobre a
tag byte a byte, começando pelo primeiro byte e avançando.
Um MAC de 32 bytes (256 bits de segurança) cai em cerca de 32 × 256 = 8192
sondagens contra um servidor remoto — viável de executar.

Esse ataque não é teórico. A [recuperação da chave de assinatura do
Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), o
[ataque TLS lucky-13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack),
os [ataques de temporização no OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
— todos usam essa mesma classe de canal lateral por temporização.

### A solução {#the-fix}

`constant_time_eq(a, b)` executa pela mesma quantidade de tempo
independentemente de onde esteja a primeira divergência. A implementação:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Propriedades principais:

1. **Sem curto-circuito.** O laço itera `a.len()` vezes em qualquer
   cenário.
2. **Acumulação por XOR em `diff`.** `diff` é `0` se, e somente se, todos os bytes
   corresponderem. Ler `diff == 0` ao final é o único ponto
   em que o resultado sai do domínio em tempo constante.
3. **A verificação de comprimento NÃO é secreta.** O invasor já conhece o
   comprimento da própria sondagem (ele a enviou), portanto retornar cedo em
   uma divergência de comprimento não vaza nada que ele já não tivesse.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Retorna true se, e somente se, as duas fatias tiverem o mesmo comprimento E cada byte
/// corresponder. O tempo de execução é O(n) independentemente do conteúdo de entrada.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Comparação de três vias (-1 / 0 / +1 como strcmp) — em tempo constante.
/// Usada pela comparação MPI em primitivas criptográficas de inteiros grandes.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

O atributo `@verify(constant_time)` é uma solicitação ao backend de
geração de código para **rejeitar** qualquer otimização que reintroduza
desvios ou acessos à memória dependentes de dados. Compilações de produção com
essa anotação impõem a restrição em tempo de compilação.

### Quando usar — sempre que você comparar segredos {#when-to-use-every-time-you-compare-secrets}

Use sempre `constant_time_eq` (nunca `==`) ao:

- Verificar uma tag de saída HMAC / Poly1305 / HKDF.
- Comparar uma tag AEAD com um valor calculado (o próprio `decrypt` do AEAD
  já faz isso internamente; se você escreveu sua própria criptografia
  combinada, também deve fazer).
- Verificar os "componentes inteiros" de uma assinatura ECDSA / Ed25519 / ML-DSA
  contra um padrão esperado.
- Verificar senhas (embora *hashing de senhas* como Argon2 seja
  mais apropriado do que HMAC para senhas).
- Conferir impressões digitais de certificados.
- Comparar qualquer segredo criptográfico (chave de sessão, token bearer, …).

### Quando NÃO usar {#when-not-to-use}

- Para **dados não secretos** — caminhos de arquivo, URLs, nomes de cabeçalho, identificadores
  de protocolo. `==` funciona bem e é mais rápido.
- Para blobs opacos **validados por prefixo de comprimento** em que o próprio comprimento é
  um segredo — nesse caso, primeiro preencha as entradas até um tamanho comum
  e depois compare.

### Exemplo rápido — assinando um cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NÃO `expected == *tag`
}
```

### Exemplo — verificando uma tag AEAD (feito para você) {#example-verifying-an-aead-tag-done-for-you}

As APIs AEAD de alto nível (`Aes128Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) já usam `constant_time_eq`
internamente. Você só precisa chamá-la se estiver trabalhando abaixo da
camada AEAD.

### Algoritmo — por que `diff == 0` é seguro {#algorithm-why-diff-0-is-safe}

A verificação `diff == 0` ao final produz um `Bool` a partir de um inteiro
de 32 bits. Na maioria das arquiteturas de CPU, `CMP` + `SETE` compilam isso em
uma única instrução sem desvio. Em arquiteturas nas quais
o compilador poderia inserir um salto condicional, o atributo
`@verify(constant_time)` faz a geração de código rebaixar para
manipulação de bits (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
para permanecer livre de desvios.

---

## Zeragem — limpando segredos da memória {#zeroise-clearing-secrets-from-memory}

### O problema {#the-problem-1}

Quando um valor que carrega um segredo (uma chave privada, uma chave de sessão, uma
senha) sai de escopo, os bytes permanecem na memória até que
outra coisa os sobrescreva. Memória paginada pode ir parar em disco via
swap; core dumps podem capturá-la; um invasor post-mortem (análise forense
de um dispositivo apreendido) pode recuperá-los.

Um `buf = [0; 32]` ingênuo não ajuda — um compilador otimizador inteligente
vê que `buf` nunca mais é lido e remove a limpeza por completo
como "eliminação de escrita morta" (dead store elimination). Isso já prejudicou código criptográfico em
toda linguagem — o OpenSSL precisou introduzir `OPENSSL_cleanse`,
a libsodium tem `sodium_memzero`, e Rust tem a crate `zeroize`.

### A solução {#the-fix-1}

Uma função de zeragem que:

1. Escreve zeros na memória.
2. Tem um efeito colateral visível ao compilador, impedindo DSE.
3. Idealmente usa uma syscall específica da plataforma (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) quando disponível.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` passa pelo intrínseco do compilador `secure_zero`,
que é rebaixado para um `memset` volátil do LLVM (`llvm.memset.p0.i64(..., i1 true)`).
Como a escrita é volátil, passes de otimização incluindo eliminação de escrita morta
e `MemCpyOpt` a preservam de `-O0` até `-O3` e em LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Zera uma fatia de bytes via memset volátil. Fatias vazias são no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Substitui cada byte em `text` por NUL preservando seu comprimento em bytes.
/// Armazenamento próprio é limpo com escritas voláteis; armazenamento respaldado por literal
/// ou compartilhado é substituído por um novo buffer preenchido com zeros.
public fn secure_zero_text(text: &mut Text);

/// Zera `n` bytes em `ptr` via memset volátil.
/// Segurança: `ptr` deve ser não nulo e apontar para uma região gravável, acessada
/// exclusivamente, de pelo menos `n` bytes.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Exemplo rápido — limpando um buffer temporário de chave {#quick-example-wiping-a-temporary-key-buffer}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

Invariantes e armadilhas principais:

- **Não libera armazenamento.** `secure_zero` sobrescreve bytes no local e não
  desaloca o contêiner. Descarte ou desaloque o valor após a limpeza.
- **Cobre apenas o buffer fornecido.** Cópias criadas antes de chamar
  `secure_zero` ou `secure_zero_text` mantêm seus bytes originais.
- **Sobrescrita em tempo constante.** Cada byte da fatia é escrito sem
  desvios dependentes de dados.

### Boas práticas — defesa em profundidade {#best-practices-defence-in-depth}

- **Segredos de vida curta.** Mantenha chaves em escopo pelo menor tempo
  possível. Carregue do keystore imediatamente antes do uso e zere
  em seguida.
- **Sem impressão de depuração.** Recuse implementar formatação `Debug` para tipos secretos. Um
  futuro atributo `@opaque_debug` imporá isso estaticamente.
- **Keystores de hardware.** Para chaves de longo prazo, o lugar ideal é
  nunca estar na memória do processo — módulo de segurança de hardware (HSM),
  KMS da plataforma ou um blob selado por TPM decifrado somente no uso.
- **Evite peculiaridades de Drop em pânico.** Um pânico durante o descarte pode impedir que a
  zeragem execute. Prefira padrões com [`ScopeGuard`](/pt-br/docs/stdlib/runtime)
  que zeram na saída do escopo independentemente do caminho.

---

## Relação com outros módulos {#relationship-to-other-modules}

- [`mac/hmac`](/pt-br/docs/stdlib/mac) — a família HMAC-SHA-2.
  Sempre verifique tags com `constant_time_eq`.
- [`aead`](/pt-br/docs/stdlib/security/aead) — a decifragem AEAD já usa
  `constant_time_eq` internamente.
- [`random`](/pt-br/docs/stdlib/random) — geradores aleatórios criptograficamente seguros e
  determinísticos (`core.random.secure` /
  `core.random.deterministic`).

---

## Estrutura de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/subtle/mod.vr` | Módulo guarda-chuva que reexporta `constant_time` e `zeroize` |
| `core/subtle/constant_time.vr` | Igualdade segura contra temporização (`constant_time_eq`) e comparação de três vias (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Limpeza volátil de memória (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Referências {#references}

- [Artigo de ataque de temporização de Bernstein](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — o ataque canônico de cache-timing no AES
- [Princípios de design da `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate `subtle` de Rust](https://docs.rs/subtle/) — primitivas semelhantes em tempo constante para o ecossistema Rust
