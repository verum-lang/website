---
sidebar_position: 19
title: FFI
description: "Documentação do Verum: FFI."
locale: "pt-br"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/pt-br/docs/language/ffi"
---

# Interface de Função Estrangeira (FFI) {#foreign-function-interface}

Verum fala C. Toda fronteira FFI usa a ABI C — não C++, não o
`extern "Rust"` do Rust, nem uma vinculação de nível mais alto que oculte o
marshalling. Isto é **honestidade semântica** aplicada à interoperabilidade:
a fronteira é um contrato em nível de sistema, e Verum se recusa a fingir o
contrário.

## Início rápido {#quick-start}

Defina um registro `@repr(C)` compatível com a ABI C (`CMetrics`) com campos
FFI de largura fixa (`Int64`, `Float64`) pronto para cruzar uma fronteira `extern "C"`:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## Blocos `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Declara funções C disponíveis para Verum. Essas declarações não geram
código — elas descrevem a assinatura do símbolo estrangeiro.

:::caution{title="Um Text não é uma string C"}

Uma chamada variádica funciona — `snprintf(buf, 32, fmt, 42)` retorna 2 e
escreve `42` em ambos os níveis — mas o argumento de formato acima é um
`const char *` de C, e `Text.as_ptr()` não lhe fornece um. `Text` possui
prefixo de comprimento sem terminador nulo, portanto o chamado lê além do fim
até encontrar um byte zero em algum lugar do heap.

A falha depende da memória adjacente do heap, o que torna fácil deixá-la
passar despercebida. Strings de comprimento idêntico podem se comportar de
maneira diferente dependendo de qual byte porventura venha depois delas na
memória:

```
"%ld"      tem sucesso se seguido por 0      "%d"       tem sucesso se seguido por 0
"%ld-x"    tem sucesso se seguido por 0      "abcde"    tem sucesso se seguido por 0
"%ld-%ld"  lê além do fim em bytes adjacentes
```

Construa você mesmo a string C com um byte `0` explícito, ou passe uma fatia
de bytes junto com seu comprimento onde o chamado aceitar isso.

:::

:::note{title="Larguras na cauda variádica"}

Os argumentos da cauda não têm tipos declarados, portanto trafegam nas
larguras próprias do Verum: `Int` com 64 bits, `Float` com 64 bits. Isso
corresponde ao que `%ld`, `%lld`, `%f` e `%p` leem. **Não** corresponde a
`%d`, que lê 32 bits — e o truncamento é silencioso:

```
%d   com 4294967338   imprime 42
%ld  com 4294967338   imprime 4294967338
```

Use o especificador de 64 bits ou estreite o valor você mesmo antes da chamada.

:::

## Convenção de chamada {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Convenções de chamada: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt` e `naked` (para interoperabilidade com assembly).

## Expondo Verum para C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Uma `public fn` com `@extern("C")` é emitida com ligação C. Seu nome deve ser
um identificador C válido.

## Contratos de fronteira {#boundary-contracts}

Toda fronteira FFI deve declarar um contrato de fronteira — não apenas tipos,
mas garantias:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Os componentes do contrato:

- **`requires`** — pré-condições que o chamador deve garantir.
- **`ensures`** — pós-condições que a biblioteca promete.
- **`memory_effects`** — o que a chamada lê, escreve, aloca e desaloca.
  Opções:
  - `Pure` — sem efeitos colaterais de memória (leituras, escritas, alocações ou desalocações).
  - `Reads(path, ...)` — lê da(s) região(ões) de memória especificada(s) (o analisador sintático ativo aceita caminhos separados por vírgula; `grammar/verum.ebnf` lista a forma base de caminho único).
  - `Writes(path, ...)` — escreve na(s) região(ões) de memória especificada(s).
  - `Allocates` — aloca nova memória no heap (o chamador assume a posse).
  - `Deallocates(path)` — libera a memória em `path`.
  - Combinados com `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — Booleano. Indica se é seguro invocar a chamada
  concorrentemente sem sincronização externa.
- **`errors_via`** — como os erros são relatados:
  - `None` — infalível.
  - `Errno` — `errno` local à thread.
  - `ReturnCode(pattern)` — valor de retorno sentinela. O analisador sintático ativo também aceita expressões de comparação como `ReturnCode(result < 0)` («valores de retorno negativos são erros») ao lado das formas de padrão de `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — a chamada retorna um valor distinto; se for igual
    a `expr`, o erro foi sinalizado. O sufixo opcional `with Errno` indica que
    `errno` carrega o código de erro: `ReturnValue(0) with Errno` (ou verificando `result.is_null()` para retornos de ponteiro).
  - `Exception` — fronteira de desenrolamento/exceção estrangeira na gramática
    do protocolo de erros FFI (`extern "C++"` em si não é suportado; envolva
    bibliotecas C++ em um shim `extern "C"`).
- **`@ownership(...)`** — declara um único modo de posse para a fronteira:
  - `transfer_to = "caller"` — a chamada retorna um recurso possuído; o
    chamador deve liberá-lo.
  - `transfer_from = "caller"` — a chamada assume a posse de um argumento; o
    chamador não deve mais usá-lo.
  - `borrow` — sem mudança de posse; o chamador retém a posse.
  - `shared` — ambos os lados mantêm uma visão com contagem de referências.

Esses contratos tornam-se obrigações SMT em cada local de chamada.

## Ponteiros brutos {#raw-pointers}

```verum
*const T            // ponteiro bruto imutável
*mut T              // ponteiro bruto mutável
*volatile T         // leitura volátil
*volatile mut T     // escrita volátil
```

- A desreferenciação é `unsafe`.
- Um ponteiro bruto pode ser nulo — construa um com `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` e teste com `ptr.is_null()` (Verum não possui palavra-chave `null`).
- Sem proteção CBGR — são endereços puros.
- **Parâmetros de saída mutáveis em aliases de ponteiro**: obter
  `&mut handle as *mut Handle` sobre uma variável local ou parâmetro mutável
  cujo tipo seja um alias de ponteiro bruto (como `type Handle is *mut Byte;`
  ou `PthreadT`) endereça o slot de pilha da vinculação em vez do valor do
  ponteiro armazenado. Funções C que preenchem um parâmetro de saída
  (`*mut Handle`) escrevem o novo handle diretamente de volta na vinculação do
  chamador tanto no Nível 0 quanto no Nível 1 AOT, enquanto empréstimos
  imutáveis (`&ptr`) continuam impondo acesso somente leitura.

## Layout {#layout}

Tipos que cruzam a fronteira FFI devem ter um layout estável. Use
`@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 terminado em nulo
    padding: [UInt8; 4],
};
```

Campos de array de tamanho fixo inline `[T; N]` dentro de registros `@repr(C)`
e registros referenciados externamente carregam extensão, alinhamento e
armazenamento de elementos exatos da ABI C tanto na compilação de código-fonte
quanto no formato serializado de transmissão VBC, incluindo arrays de
registros e arrays aninhados. A resolução de layout expande por meio de aliases
de tipo declarados (como `type CcBytes is [Byte; 20];`), newtypes transparentes
de campo único (`type Handle is (*mut Byte);`), enums unitários que carregam
uma representação inteira explícita (`@repr(UInt8)`, `@repr(Int32)` e outras
representações inteiras de largura fixa), módulos inline aninhados e
declarações `@ffi("...") extern fn` de função única, além de blocos
`extern "C"` e `ffi`.

O interpretador realiza o marshalling entre o layout C declarado e o
armazenamento de elementos Verum ativo em ambas as direções; um array fixo
inline é disposto diretamente dentro do registro em vez de ser substituído
por um ponteiro.

A validação de layout falha de forma fechada em tempo de compilação em vez
de fabricar silenciosamente campos do tamanho de ponteiro:

- Extensões de array devem resolver para constantes positivas dentro do limite
  de tamanho de layout, e o aninhamento de agregados e a expansão de aliases
  têm profundidade limitada (no máximo 8 níveis).
- Tipos de campo não C sem suporte — `Tuple`, `Slice` sem tamanho fixo,
  `Text`, tipos genéricos, caminhos de tipo não resolvidos, tipos soma sem um
  `@repr(...)` inteiro explícito, aliases de tipo cíclicos ou excessivamente
  profundos e registros recursivos por valor — são erros em tempo de
  compilação.
- Arrays fixos `[T; N]` (diretamente ou por meio de um alias de tipo) não
  podem ser passados nem retornados por valor em assinaturas de funções
  estrangeiras. Em vez disso, passe um ponteiro ou referência: `&[T; N]`,
  `&mut [T; N]`, `&unsafe [T; N]`, `*const [T; N]` e `*mut [T; N]` continuam
  sendo parâmetros de ponteiro válidos.

Em alvos ARM e x86 de 64 bits, um chamador AOT pode emprestar um registro
`@repr(C)` plano construído localmente de campos booleanos e inteiros para uma
função estrangeira de assinatura fixa. O compilador dispõe cada campo em seu
deslocamento C declarado. Para um parâmetro mutável, ele copia os campos de
volta após a chamada. Por exemplo, `kevent` do Darwin relata quatro bytes
disponíveis para um pipe contendo quatro bytes. Seu filtro com sinal e o
valor completo de usuário do tamanho de ponteiro chegam ao chamador.

O backend nativo AOT deve conseguir identificar a alocação do registro e
corresponder aos nomes e tipos de campos declarados. O rebaixamento nativo
falha de forma fechada — em vez de passar cabeçalhos de objeto Verum brutos —
em retornos de agregados por valor, parâmetros de agregados por valor que
exigem adaptação de campos, chamadas variádicas ou indiretas não adaptadas de
agregados, registros com armazenamento desconhecido e layouts com arrays
inline ou registros aninhados que exijam conversão.

`@repr(transparent)` para invólucros newtype:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Interoperabilidade de strings {#string-interop}

Strings C são `*const Byte` (terminadas em nulo). Verum não possui
`from_c_str`: um ponteiro não é uma fatia, então você fornece o comprimento e
decodifica explicitamente.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` retorna `Result<Text, Utf8Error>` — a validação é um valor que
você trata, não algo que acontece de forma invisível durante uma conversão.
Em vez disso, `Text.from_utf8_lossy` substitui por caracteres de substituição.
Sequências de bytes brutas não terminadas em nulo usam `&unsafe [Byte]`.

## Callbacks {#callbacks}

Passe uma função Verum nomeada para um parâmetro de tipo função de uma
declaração `extern "C"`. O compilador nativo usa os tipos de parâmetro e de
resultado para gerar o ponto de entrada C. O comparador a seguir recebe dois
ponteiros para bytes ativos e retorna um `Int32` negativo, zero ou positivo.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Um callback pode receber ponteiros brutos e valores escalares suportados. Seus
argumentos e valor de retorno devem corresponder à assinatura C declarada. A
entrada nativa tem tempo de vida do programa. O chamador deve manter vivos
quaisquer dados acessados por meio de um ponteiro em cada invocação. Estado
capturado, contextos de tempo de execução, funções assíncronas, assinaturas
que lançam erros e agregados passados por valor exigem uma interface
diferente.

## Integração com o sistema de compilação {#build-system-integration}

`Verum.toml` (`verum.toml` em minúsculas é aceito como fallback legado):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Ou use um script de compilação para configurações complexas. Consulte
**[Sistema de compilação](/pt-br/docs/tooling/build-system)**.

## O que Verum não faz {#what-verum-does-not-do}

- **Sem bindgen**: Verum não gera vinculações FFI automaticamente a partir de
  cabeçalhos C. Vincular uma biblioteca C é um ato deliberado de autoria de
  contrato.
- **Sem `extern "C++"`**: C++ com seu zoológico de ABIs está fora de escopo.
  Envolva C++ em um shim C.
- **Sem auto-marshalling**: `Text` não se transforma silenciosamente em
  `char*`. Você escreve a conversão.

## Exemplo prático — uma vinculação mínima para `libsodium` {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// Buffers de bytes FFI DEVEM atravessar fronteiras C como arrays empacotados `[Byte; N]`
// (ou subfatias `&[Byte]` / `&mut [Byte]` apoiadas por armazenamento de bytes empacotado),
// nunca `List<Byte>.as_mut_ptr()`, pois `List<Byte>` armazena slots NaN-boxed de 8 bytes
// em vez de bytes `uint8_t` contíguos.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Todo bloco `unsafe` tem escopo estreito, o contrato de fronteira fixa o que a
biblioteca lê e escreve, e SMT descarrega o `requires` em cada local de
chamada. Consulte **[Livro de Receitas → FFI](/pt-br/docs/cookbook/ffi)** para um
passo a passo completo incluindo tradução de erros.

## Veja também {#see-also}

- **[Livro de Receitas → FFI](/pt-br/docs/cookbook/ffi)** — passo a passo
  ponta a ponta com tradução de erros na fronteira.
- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Stdlib → sys](/pt-br/docs/stdlib/sys)** — a camada de inicialização do
  núcleo V-LLSI, que usa a mesma maquinaria FFI.
- **[Arquitetura → geração de código](/pt-br/docs/architecture/codegen)** — como o
  backend LLVM emite trampolins FFI.
