---
sidebar_position: 30
title: Propriedades de tipo
description: "Metadados de tipo em tempo de compilação via T.size, T.alignment, T.name e afins."
locale: "pt-br"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/pt-br/docs/language/type-properties"
---

# Propriedades de tipo {#type-properties}

Verum trata tipos como valores de primeira classe em tempo de compilação. Qualquer expressão
de tipo carrega um conjunto de **propriedades** — constantes que descrevem
sua forma, sua identidade e seus limites — acessíveis com notação de ponto
comum:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Sem parênteses. Sem função intrínseca. Propriedades são valores anexados
ao próprio tipo; o compilador as resolve a partir da declaração e de
seus argumentos de tipo. Chamadas genéricas interpretadas retêm esses argumentos como testemunhas.

Layout e identidade usam essas propriedades diretamente; não há funções
paralelas na biblioteca padrão como `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`,
`type_id<T>()` ou `type_name<T>()`.
Esses nomes não são funções embutidas implícitas do compilador. Um projeto pode declarar suas próprias
funções com esses nomes; aplicam-se as verificações comuns de assinatura e argumentos.
As formas `@size_of(T)` e `@align_of(T)` são recusadas: use `T.size` e
`T.alignment`, ou `T.stride` ao espaçar elementos em um array.

## O conjunto completo de propriedades {#the-full-property-set}

Da gramática:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Propriedade   | Tipo     | Significado                                                      |
|---------------|----------|------------------------------------------------------------------|
| `T.size`      | `Int`    | Tamanho de um valor de `T` em bytes.                             |
| `T.alignment` | `Int`    | Alinhamento exigido em bytes.                                    |
| `T.stride`    | `Int`    | Tamanho arredondado para cima pelo alinhamento — o passo em um array. |
| `T.min`       | `T`      | Menor valor finito de um tipo escalar numérico.                  |
| `T.max`       | `T`      | Maior valor finito de um tipo escalar numérico.                  |
| `T.bits`      | `Int`    | Largura de armazenamento de um tipo numérico, `Bool` ou `Char`.  |
| `T.name`      | `Text`   | O nome canônico do tipo como uma string em tempo de compilação.  |
| `T.id`        | `UInt64` | Identidade verificada do tipo completo dentro de um programa vinculado. |

O compilador resolve propriedades a partir dos metadados de declaração. Consultas genéricas
retêm suas testemunhas de tipo até a especialização ou execução interpretada.
Metadados ausentes são um erro; uma propriedade não é uma promessa de que reflexão
arbitrária possa ser executada em um contexto de expressão constante.

## Funciona em qualquer expressão de tipo {#works-on-any-type-expression}

As propriedades aplicáveis dependem do tipo resolvido. Propriedades de layout
funcionam tanto em tipos definidos pelo usuário quanto em primitivos.

```verum
// Primitives
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (Unicode scalar value)

// User-defined types
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Arrays and slices
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// References — compile-time constants for each tier
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (tier 1: raw pointer)
&unsafe Int.size               // 8   (tier 2: raw pointer)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Generic types in a polymorphic function
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Um tipo soma comum reserva oito bytes para a tag de variante e a contagem de campos.
Cada campo da maior variante adiciona um slot de valor de oito bytes. Uma soma com
apenas variantes unitárias tem tamanho oito. Uma soma cuja maior variante carrega três
campos tem tamanho e passo 32 e alinhamento oito. Cargas úteis genéricas ocupam
os mesmos slots. Essas propriedades excluem o cabeçalho de alocação.

Uma soma com um discriminante explícito sem sinal pode usar esse layout quando
toda variante carregar dados. O compilador verifica se toda tag cabe na
largura especificada. Por exemplo, `@repr(UInt8)` admite ordinais de 0 a
255. A carga útil ainda começa no próximo slot de oito bytes. Uma variante com
dois campos, portanto, ainda precisa de 24 bytes.

A consulta de layout aceita uma única diretiva `@repr(UInt8)`, `@repr(UInt16)` ou
`@repr(UInt32)` em uma soma desse tipo. Com uma variante unitária, uma diretiva de
layout adicional ou uma representação sem suporte, uma largura de tag explícita
por si só não consegue estabelecer o tamanho e o alinhamento.

Dentro de `describe<T>`, cada monomorfização substitui o `T`
concreto — há uma versão por `T` que o chamador fornece, cada uma com
`T.size` dobrado para sua constante.

## Propriedades numéricas {#numeric-properties}

`T.min` e `T.max` fornecem o menor e o maior valores finitos de um
tipo escalar inteiro ou de ponto flutuante registrado. A declaração resolvida
fornece a representação, a largura e a sinalização. Aliases transparentes
preservam esses limites, incluindo todos os 128 bits de `Int128` e `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Aqui `probe` retorna `2^128 - 1`. Um tipo nomeado como um tipo numérico não
adquire sua representação. Implementar `Numeric` por si só também não fornece
limites escalares: registros, `Bool` e `Char` não podem usar `min` ou `max`.
Uma consulta concreta sem suporte é um erro de compilação.

Para tipos de ponto flutuante, `min` é o valor finito mais negativo, e `max`
é o maior valor finito positivo. Nenhuma das propriedades retorna infinito;
`min` não significa o menor valor positivo.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Isso retorna o limite inferior finito de `Float32`, aproximadamente `-3.4028235e38`.
Os limites correspondentes de `Float64` são aproximadamente `-1.7976931348623157e308`
e `1.7976931348623157e308`.

Uma consulta genérica permanece adiada até que a especialização ou a execução
interpretada forneça a testemunha de tipo completa:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

A função `probe` especializada retorna `-2^127`. Uma chamada interpretada falha se sua
testemunha estiver ausente ou se resolver para um tipo sem limites escalares.

`T.bits` descreve a largura de armazenamento e também está disponível para `Bool` e `Char`;
essa disponibilidade não confere extremos numéricos a nenhum dos dois tipos.

## Nomes e identificadores {#names-and-identifiers}

`T.name` é um texto de diagnóstico derivado da declaração resolvida. Tipos
nominais incluem seu módulo; aliases usam o nome de destino, e argumentos genéricos
permanecem visíveis. Um nome de diagnóstico não autoriza uma coerção de tipo nem estabelece identidade.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` identifica um tipo completo resolvido **dentro de um programa vinculado**.
Em um valor de registro, `entry.id` lê o campo declarado com seu próprio tipo.
A busca de campo através de um proprietário com desreferenciamento segue a mesma regra.
Aliases normalizam para seus destinos. Declarações nominais distintas, argumentos
genéricos, comprimentos de arrays e mutabilidade ou níveis de segurança de referência permanecem
distintos. Nomes de exibição não estabelecem identidade.
O tipo unitário pode ser usado como argumento genérico em uma consulta de identidade.
Consultas de identidade exigem as declarações do programa vinculado; um avaliador
meta isolado não consegue materializar uma identidade a partir da grafia no código-fonte.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Cada identificador compacto é verificado em relação à sua chave canônica completa. Uma
colisão falha em vez de igualar dois tipos. Testemunhas não resolvidas, declarações
ausentes, aliases cíclicos e aninhamento excessivo também falham. Tipos chamáveis
cujos metadados omitem o contrato computacional completo não podem ser identificados.

Use identidades para comparar tipos resolvidos dentro do programa. Elas não são
estáveis entre compilações, programas vinculados separadamente ou versões do compilador; não
as armazene como identificadores de esquema de banco de dados ou tags de protocolo de rede. A igualdade
de dois números por si só não autoriza uma coerção de tipo nem substitui uma testemunha de tipo verificada.

## Referências, fatias e tuplas {#references-slices-and-tuples}

Tipos de referência possuem tamanhos bem definidos por nível:

| Forma de referência    | Tamanho  | Observações                                          |
|------------------------|----------|------------------------------------------------------|
| `&T` (nível 0, com tamanho fixo) | 16 bytes | ThinRef — ptr + geração + capacidades      |
| `&T` (nível 0, sem tamanho fixo) | 32 bytes | FatRef — ThinRef + metadados + deslocamento + reservado |
| `&checked T` (nível 1) | 8 bytes  | ponteiro bruto                                       |
| `&unsafe T` (nível 2)  | 8 bytes  | ponteiro bruto                                       |

Uma fatia `&[T]` sempre assume a forma FatRef (32 bytes).

Tuplas possuem o mesmo layout de registros anônimos:

```verum
(Int, Bool).size               // 16 — 8 for Int + 1 for Bool + 7 padding
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Uso em refinamentos e tipos {#use-in-refinements-and-types}

Propriedades de tipo participam de predicados de refinamento e limites de
arrays:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Como as propriedades são constantes, o resolvedor SMT trata-as como
literais numéricos concretos durante a verificação.

## Exemplos {#examples}

### Dimensionamento de arena {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Depuração reflexiva {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Asserção em tempo de compilação {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Veja também {#see-also}

- **[Tipos](/pt-br/docs/language/types)** — a gramática de tipos.
- **[Tipos de refinamento](/pt-br/docs/language/refinement-types)** — usando `T.size` em predicados.
- **[`stdlib/mem`](/pt-br/docs/stdlib/mem)** — operações de memória.
- **[Metaprogramação](/pt-br/docs/language/meta/overview)** — programação em tempo de compilação.
