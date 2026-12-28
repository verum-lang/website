---
sidebar_position: 1
title: "Dil Bilgisi (EBNF)"
description: "Verum'un tam sözcüksel ve sözdizimsel dil bilgisi — yetkili belirtim."
locale: "tr"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/tr/docs/reference/grammar-ebnf"
---

# Dil Bilgisi — EBNF {#grammar-ebnf}

Biçimsel dil bilgisi (`grammar/verum.ebnf`), Verum'un tam yüzey sözdizimini
tanımlar; projedeki her ayrıştırıcı, IDE tümleştirmesi ve kanıt aracı buna
uygun hareket eder.

:::info{title="Yetkili belirtim"}
Sürüm 3.0 — Biçimsel Dil Bilgisi Belirtimi.
Tüm ayrıştırıcılar, IDE araçları ve kanıt araçları `grammar/verum.ebnf` ile uyumludur.
:::

## Hızlı başlangıç {#quick-start}

Verum'un temel EBNF üretimlerinin (`type ... is` toplam türü, `match` ifadesi,
biçim değişmezi `f"..."` ve `fn main()`) tek bir dosyada birlikte nasıl
çalıştığını görün:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## Okuma kuralları {#reading-conventions}

Dil bilgisi, aşağıdaki meta-simgelerle **ISO tarzı EBNF** kullanır:

| Gösterim | Anlam |
|---|---|
| `=` | kural tanımı |
| `,` | birleştirme (ardışık dizilim) |
| `\|` | seçeneklilik (alternasyon) |
| `[...]` | isteğe bağlı (sıfır veya bir) |
| `{...}` | tekrar (sıfır veya daha fazla) |
| `(...)` | gruplama |
| `'literal'` veya `"literal"` | sonbirim simgesi (terminal) |
| `..` | karakter aralığı (ör. `'a'..'z'`) |
| `(* ... *)` | kaynakta yorum |
| `epsilon` | boş üretim |

Kural adları **`snake_case`** biçimindedir. Sonbirimler tırnak içine alınır.

## Dil bilgisine kodlanmış tasarım ilkeleri {#design-principles-encoded-in-the-grammar}

Her üretim, bilinçli bir dil kararını yansıtır. Altısı öne çıkar:

1. **En aza indirilmiş çekirdek ayrılmış sözcük dağarcığı** — `let`, `fn` ve
   `is` 3 çekirdek ayrılmış anahtar sözcüktür; değişken bağlama konumunda
   51 ek belirteç daha reddedilir (toplamda 54 bağlanamaz tanımlayıcı); diğer
   tüm anahtar sözcükler bağlamsaldır. Bkz. [Anahtar Sözcükler](/tr/docs/reference/keywords).
2. **Birleşik tür tanımları** — `type T is …` kayıtları, varyantları,
   protokolleri, sigma türlerini, tümevarımsal/eş-tümevarımsal türleri, takma
   adları ve varoluşsal türleri kapsar.
3. **Açık bağlam sistemi** — `using [...]` bir işlevin bağımlı olduğu çalışma
   zamanı bağlamlarını bildirir.
4. **Üç katmanlı referanslar** — `&T`, `&checked T`, `&unsafe T`.
5. **`!` sonekli makro yok** — derleme zamanı yapılarının tümü `@` kullanır.
6. **`is` işleci örüntü testi makrolarının yerini alır** — örüntüler ifadelerde
   birinci sınıf yapı taşlarıdır (`value is Some(x)`).

---

## Katman 1 — Sözcüksel Dil Bilgisi {#layer-1-lexical-grammar}

### 1.1 Boşluklar ve yorumlar {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Blok yorumlar keyfi derinliğe kadar **iç içe geçebilir**
(`/* outer /* inner */ still outer */`) ve yerleşik saf-Rust tarayıcısı
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`) tarafından
`O(1)` yığın alanıyla yinelemeli olarak izlenir.
Belge yorumları yüzey sözdizimi şekeridir (`///` → `@doc("…")`).

### 1.2 Tanımlayıcılar {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` ve `digit`, ASCII'ye ek olarak Unicode'u da (`unicode_letter`,
`unicode_digit`) kabul eder — Verum kaynağı tamamen Unicode uyumludur. Tür
parametresi adları geleneksel olarak UpperCamelCase biçimindedir.

### 1.3 Anahtar sözcükler {#1-3-keywords}

#### Çekirdek ayrılmış (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Bu üç çekirdek belirteç her yerde ayrılmıştır ve hiçbir zaman tanımlayıcı
olarak kullanılamaz.

#### Dil bilgisi anahtar sözcük grupları ve `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Yukarıdaki gruplara ait olmayan ancak bağlama konumunda ayrılmış sözcükçözümleyici belirteçleri *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

Değişken bağlama konumunda (`let <name> = ...`, işlev parametreleri ve örüntü
bağlamaları), **54 tanımlayıcı bağlanamaz**:

- **3 çekirdek ayrılmış anahtar sözcük**: `let`, `fn`, `is`.
- `crates/verum_fast_parser/src/pattern.rs` içinde **`error<E071>` ile reddedilen
  45 ek anahtar sözcük** (kontrol akışı sözcükleri ile `view`, `checked`,
  `async`, `move`, `in`, `as`, `type`, `where`, `with`, `const`, `static`,
  `unsafe`, `public`, `pub`, `private`, `mount`, `try`, `throw`, `throws`,
  `defer`, `errdefer`, `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`,
  `inductive`, `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`,
  `typeof`, `unknown` dahil toplam 48 `E071` anahtar sözcüğü).
- **6 özel örüntü, değişmez veya alıcı belirteci**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Tüm ayrılmış, bağlanamaz ve bağlamsal anahtar sözcüklerin eksiksiz 3 katmanlı
sınıflandırması için bkz. [Anahtar Sözcükler](/tr/docs/reference/keywords).

`default` bir sözcükçözümleyici anahtar sözcüğü değildir — olağan bir tanımlayıcı
olarak ayrıştırılır ve `impl_item` içinde bağlamsal olarak denetlenir; böylece
`fn default()` ve `T.default()` sorunsuz ayrıştırılır. `cog` kurallı kök modül
anahtar sözcüğüdür; uyumluluk amacıyla `crate_alias = 'crate'` aynı belirtece
çözümlenir.

### 1.4 Değişmezler {#1-4-literals}

#### 1.4.1 Sayısal {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

Basamakların içinde her yerde alt çizgiye izin verilir (`1_000_000`); ondalık,
sekizlik veya ikilik sonekten önce alt çizgi zorunlu değildir (`42i32`).
Onaltılık değişmezler, onaltılık basamaklarla belirsizliği önlemek için
sonekten önce alt çizgi kullanır (`0xFF_u8`). Sözcükçözümleyici ayrıca ondalık
noktası olmayan bilimsel kayan noktalı sayıları (`1e10`) ve IEEE 754 onaltılık
kayan noktalı sayıları (`0x1.8p10`) da destekler.

#### 1.4.2 Metin, baytlar ve karakterler {#1-4-2-text-bytes-and-characters}

Verum'un **iki metin değişmezi biçimi** vardır (bilinçli olarak en aza indirilmiştir):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Üçlü tırnak (`"""..."""`) **her zaman hamdır ve çok satırlı kullanıma uygundur**.
`"""` dizisini doğrudan metin olarak yerleştirmek için tırnakları iki katına
çıkarın (`"""" ... """"`). Rust tarzı `r#"…"#` ham dizgiler kurallı sözdiziminin
parçası değildir. Tek baytlık değişmezler (`b'x'`, `b'\n'`, `b'\x41'`) bir
`Byte` (`UInt8`) üretir ve hem ifadelerde hem de örüntülerde geçerlidir.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Biçim dizgileri (ara değerleme) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Keyfi ifadeler ara değerlenebilir: `f"x = {x}, y = {y + 1:.3}"`.
Üçlü tırnaklı `f"""..."""` ham çok satırlı metni `{...}` ara değerlemesi ile
birleştirir.

#### 1.4.4 Etiketli değişmezler {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Biçim etiketi, kategoriye göre özel bir adsal (nominal) anlamsal tür atar:

| Kategori | Etiketler |
|---|---|
| Veri değişimi | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Sorgu dilleri | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Örüntü eşleme | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Tanımlayıcılar | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Zamansal | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Ağ | `ip`, `cidr`, `mac`, `host` |
| Sürümleme / kodlama | `ver`, `semver`, `b64`, `hex`, `pct` |
| Yapılandırılmış | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Kod / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Bilimsel | `chem`, `music`, `geo` |
| Özel | herhangi bir `identifier` |

Tür denetimi sırasında `json#"…"`, `sql#"""…"""`, `rx#"…"` ve `url#"…"`
gibi etiketler `Text` yerine karşılık gelen anlamsal türlerini (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) alır. `LiteralRegistry` üzerinden derleme zamanı
içerik doğrulaması `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`)
içinde çalışırken, varsayılan CLI `verum check` / `verum run` hattı şu anda
değişmez içeriğini doğrulamadan adsal türü atar; bkz.
[Etiketli Değişmezler](/tr/docs/language/tagged-literals).

#### 1.4.5 Bileşik ve bağlama uyarlanan değişmezler {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Mantıksal {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 İşleçler {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` ve `<->`, `requires`, `ensures` ve kanıt önermelerinde kabul edilen
belirtim bağlaçlarıdır. Olağan bir çalışma zamanı ifadesinde gerektirme için
`!a || b` yazın.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Tam öncelik sırası için bkz. [İşleçler](/tr/docs/reference/operators).

### 1.6 Noktalama işaretleri {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Katman 2 — Sözdizimsel Dil Bilgisi {#layer-2-syntactic-grammar}

### 2.1 Programlar ve öğeler {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

Bir **katman** (`layer`), adlandırılmış bir `provide` bağlamaları grubudur ve
katmanlar `+` ile birleşir:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Birleştirme biçimi katmanları soldan sağa alır; başlatma sırası sağlanan
bağlamlar arasındaki bağımlılıklardan türetilir, dolayısıyla yazım sırası
çalıştırma sırası değildir.

### 2.2 Görünürlük ve öznitelikler {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` belirli bir çözücü yerine **anlamsal bir strateji** seçer — derleyici
yönlendiriciye göre bir bağdaştırıcı veya portföy belirler.
Bkz. [SMT yönlendirmesi](/tr/docs/verification/smt-routing).

`verify_strategy` içindeki on üç kurallı strateji kesin olarak monoton bir
ν-sıra merdiveni üzerinde düzenlenmiştir (tam merdiven için bkz.
[Kademeli doğrulama](/tr/docs/verification/gradual-verification)). Liste biçimi
bir geri dönüş sırası zincirler: `@verify([proof, static, runtime])` önce
`proof` çalıştırır; başarısız olursa `static`, ardından `runtime` stratejisine
döner. Zincirler en güvenilirden en az güvenilire doğru yazılır; çekirdek
`@verify([runtime, proof])` gibi monotonluğu bozan zincirleri reddeder.

#### Öznitelik sınıflandırması {#attribute-classification}

Verum'un öznitelikleri iki mimari sınıfa ayrılır:

**1. Derleyici içi türlendirilmiş öznitelikler** — ayrıştırıcıda ada göre tanınır;
anlamsal şekilleri `verum_ast::attr::typed::*` içinde yaşar, çünkü derleyici
geçişleri (TCB, ardışık düzen, denetim gezgini ve CLI sürücüsü) derleme zamanında
bunlara göre yönlendirme yapar:

| Öznitelik | Rol | Yönlendirme noktası |
|---|---|---|
| `@verify(strategy)` | Doğrulama merdiveni seçimi | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Güvenilir sınır çerçeve aksiyomu | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Çerçeveler arası çeviri köprüsü | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Program, tanık ve sözleşme çıkarımı | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Etkin (actic) gerçekleştirim ek açıklaması | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis erişilebilirlik işaretçisi | denetim gezgini |
| `@quantity(0 \| 1 \| omega)` | Nicel tür çokluğu | tür denetleyici |
| `@derive(Protocol, ...)` | Protokol türetme | türetme makroları |
| `@cfg(...)` | Koşullu derleme (bir öğeyi veya `@cfg(...) { ... }` bloğunu kapsar) | koşullu derleme geçişi |
| `@inline` / `@cold` / `@repr(C)` / vb. | Kod üretimi ve yerleşim ipuçları | kod üretimi |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) mimari modül şekli | `verum_kernel::arch` ve ATS-V derleyici aşaması |

**2. Meta-sistem danışma öznitelikleri** — genel `identifier(args)` biçimiyle
ayrıştırılır; anlamsal doğrulama `core/meta/diakrisis_attrs.vr` (ve diğer
meta-modüller) içinde yer alır. Ayrıştırıcı uzantısı gerekmez ve kullanıcılar
kendi meta-modüllerinde benzer sınıflandırıcılar tanımlayabilir:

| Öznitelik | Rol | Meta-fn |
|---|---|---|
| `@effect(kind)` | Etkin hesaplama kategorisi işaretçisi | `parse_effect_attr` |
| `@infinity_category(level)` | Yüksek kategorik düzey işaretçisi | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Kendi kendini sürdüren sistem ek açıklaması | `parse_autopoietic` |
| `@ludic_design` | Ludics tasarım sınıflandırması | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Kesme elemesi normalleştirme sınırı | `parse_cut_elimination` |

**Mimari ilke:** *türlendirilmiş öznitelikler, başarım veya TCB kısıtlarının
önemli olduğu derleyici içi yönlendirmeler için ayrılmıştır*. Derleyici içi
yönlendirmeye katılmayan danışma işaretçileri meta-sisteme aittir — sıfır dil
bilgisi şişkinliği, kullanıcı tarafından genişletilebilirlik ve `.vr` kaynağında
tek bir doğruluk kaynağı.

#### ATS-V `@arch_module(...)` — Mimari Tür Sistemi {#ats-v-archmodule-architectural-type-system}

`@arch_module(...)` türlendirilmiş özniteliği, genel `attribute_args = named_arg_list`
biçimiyle ayrıştırılan **adlandırılmış argümanlar** alır (yeni dil bilgisi üretimi
yoktur). Her alan kurallı Verum sözdizimini yeniden kullanır: enum türündeki alanlar
için varyant kurucuları, koleksiyonlar için liste değişmezleri ve referanslar için
tanımlayıcı yolları.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Yapıcı (Constructive)
    cve_closure_V_strategy = certified,          // V — @verify merdiveni
    cve_closure_E = AuthenticationServer,        // E — Yürütülebilir giriş noktası
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

ATS-V aşaması `@arch_module(...)` adlandırılmış argümanlarını kurallı bir `Shape`
kaydına ayrıştırır, katalog genelinde mimari anti-örüntü denetimlerini çalıştırır ve
hem makine hem de insan tüketiciler için tasarlanmış yapılandırılmış tanılar üretir.

Tam mimari tür sistemi yüzeyi için [Türler Olarak Mimari](../architecture-types/index.md)
sayfasına ve örüntü başvurusu için
[anti-örüntü kataloğuna](../architecture-types/anti-patterns/overview.md) bakın.

### 2.3 Modüller ve içe aktarmalar {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` kurallı kök modül yazımıdır (`cog.math.Vector`, `public(cog)`);
uyumluluk amacıyla `crate` aynı belirtece çözümlenir. `public` görünürlüğüne
sahip bir `mount`, bağlanan öğeleri çevreleyen modülün genel yüzeyinin bir
parçası olarak yeniden dışa aktarır.

### 2.4 Tür tanımları — birleşik `is` sözdizimi {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

Bir **tümevarımsal** (`inductive`) tür, kurucuları tarafından tanımlanır ve
iyi-temellidir — her değer sonludur, bu nedenle üzerindeki yapısal özyineleme
sonlanır:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Bir **eş-tümevarımsal** (`coinductive`) tür, yıkıcıları — üzerinde yapılabilecek
gözlemler — tarafından tanımlanır ve değerleri sonsuz olabilir. Sonlanma yerine
üretkenlik açısından değerlendirilen `cofix` işlevlerinin ürettiği tür budur:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata`, aynı fikrin her alanın bir gözlem olduğu kayıt biçimindeki kabul
edilen bir yazımıdır. Sözcükçözümleyici için bir anahtar sözcük değil, olağan bir
tanımlayıcıdır:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Kayıtlar, varyantlar ve yüksek tümevarımsal türler {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Tür konumundaki kayıt türleri, satır çokbiçimliliği için isteğe bağlı
   bir sondaki satır uzantısı kabul eder. Kapalı bir kayıt `| r` öğesini
   atlar; genişletilebilir bir kayıt ek alanları satır değişkeninde yakalar. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Yüksek tümevarımsal türler (HIT'ler), yol kurucularını ya aralık uç noktalarıyla
(`= a..b`, daha yüksek hücreler için parantezli aralıkları iç içe geçirerek) ya
da `core/math/hott.vr` içinde kullanıldığı gibi yol tür ek açıklamalarıyla
bildirir:

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Varyant adları kendi ad alanlarında (`Type.Variant`) yaşar; böylece bağlamsal
sözcükler ve kurucu adları yerel değişkenlerle çakışmaz.

#### Sigma (bağımlı çift) türleri {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protokoller {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### İyileştirmeler {#refinements}

```ebnf
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 İşlevler {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = üreteç *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Çalışma zamanı işlev sözleşmeleri: dönüş türünden bağımsız olarak
   imzadan sonra gelen bir dizi tümcecik. `@ghost` yalnızca kanıta özel silinen tümcecikleri işaretler. *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**Niteleyici sırası** sabittir ve dil bilgisi tarafından zorunlu kılınır:
`pure → meta(N) → async → cofix → unsafe`.

| Niteleyici | Anlambilim |
|---|---|
| `pure` | Derleyici tarafından doğrulanmış saf hesaplama özelliği (G/Ç veya dış mutasyon yok) |
| `meta`, `meta(N)` | Derleme zamanı yürütmesi; `N` düzeyinde aşamalı |
| `async` | Gövdesinde `.await` kullanımına izin veren eşzamansız işlev bağlamı (çağrılar hevesle yürütülür ve bildirilen sonuç türünü döndürür; ertelenmiş yürütme için `spawn` veya açık `Future<Output = T>` değerleri kullanın) |
| `cofix` | Eş-tümevarımsal sabit nokta; gövde `copattern_body` olmalıdır |
| `unsafe` | Manuel güvenlik kanıtları gerektiren güvenli olmayan işlemlere izin verir |

#### Parametreler {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Güvenli eşzamanlı bir işlev, adlandırılmış yönetilen bir referansa veya
yönetilen bir alıcıya `@noescape` uygulayabilir. Ödünç alma çağrı sınırında
sona erer. Bir protokol geçersiz kılması, karşılık gelen alıcı veya argüman
üzerindeki gereksinimi devralır.

### 2.6 Genel türler (Generics) {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* bağlam çokbiçimliliği *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Tür düzeyi özellikleri {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Türler {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### Referanslar (üç katman), ham işaretçiler ve yaşam süreleri {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Katman 0 yönetilen CBGR referansı (`ThinRef` 16 bayt veya `FatRef` 32 bayt).
- `&checked T` / `&checked mut T` — Katman 1 kaçış-doğrulanmış referans (0 ns çalışma zamanı denetimi).
- `&unsafe T` / `&unsafe mut T` — Katman 2 denetimsiz referans (0 ns, manuel güvenlik kanıtı).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — FFI ve çıplak donanım (bare-metal) sistem kodu için ham ve MMIO işaretçileri.
- `lifetime` (`'a`, `'static`) — uyumluluk ve tanılar için sözcükçözümlenir ve ayrıştırılır, ardından **CBGR tarafından atılır**; yaşam süresi ek açıklamaları hiçbir tür denetimi kısıtı getirmez, çünkü bellek güvenliği CBGR nesilleri aracılığıyla sağlanır.

#### İşlev türleri {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: işlev türü kendi tür parametrelerini niceler *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

`callable_input` içindeki adlandırılmış bir parametre, sonraki parametre
türlerinin ve dönüş türünün kapsamına girerek bağımlı işlev imzalarını
destekler.

#### Statik ve dinamik protokol türleri {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P`, kurallı statik protokol türüdür (öğe düzeyindeki
`implement P for T` ile eşleşecek şekilde derleme zamanında tekbiçimleştirilir);
`impl P` aynı konumda bağlamsal bir tanımlayıcı olarak kabul edilir. `dyn P`
dinamik yönlendirmeyi seçer.

#### Bağımlı işlev türleri (Π) {#dependent-function-types-π}

`Pi` üretimi yoktur, çünkü `Pi` yüzey sözdizimi yoktur. `Π`, çekirdeğin
bağımlı-işlev türü için kullandığı addır; bir program bağımlı işlevin kendisini
yazar ve onun çözümlenmesine izin verir:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

Her iki biçim de aynı `Ty::Pi` düğümüne çözümlenir. `type X is Pi (n: Int) . T;`
bir ayrıştırma hatasıdır — ayrıştırıcı `.` noktasında durur. Bkz.
[bağımlı türler](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Evren hiyerarşisi {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` öngörülü (predicative) hiyerarşidir.
- `Prop : Type(1)` önermeleri sınıflandırır; tek başına evren denetimi kanıt silmesini tesis etmez.
- `max(u, v)` her iki düzey işlenenini de korur. `imax` desteklenmez.
- Düzey çokbiçimliliği jeneriklerde `universe u` veya `u: Level` kullanır.

Bkz. [language/universes.md](../language/universes.md).

#### Tensör değişmezleri ve standart kütüphane tensörleri {#tensor-literals-and-standard-library-tensors}

Sabit şekilli CPU tensör değişmezleri `tensor<shape> Element { ... }`
ifade üretimini (`tensor_literal_expr`, §2.11) kullanır; burada somut boyutlar
çıkarılır ve `let` bağlamaları ile eleman bazlı işlemler boyunca şekil
denetiminden geçirilir. Standart kütüphanedeki dinamik şekilli tensörler
`core.math.tensor.Tensor<T>` (bir `DynTensor<T>` takma adı) kullanır:

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Bkz. [language/tensor-types.md](../language/tensor-types.md).

#### Tür tanımlarında doğrusallık {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

`type_def` yapısına bağlanır (bkz. §2.4). `linear T` tam olarak bir kez
tüketilmelidir; `affine T` en fazla bir kez tüketilebilir. Nitelemesiz türler
kısıtsızdır. Bulaşma kuralı doğrusallığı alanlar ve varyantlar üzerinden yukarı
yayar; bkz. [language/linearity.md](../language/linearity.md).

#### Kübik / bağımlı {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* Path<A>(a, b) yapısını çalışma zamanı değerleriyle
                        indekslenen keyfi bağımlı tür kurucularına genelleştirir:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Yetki kısıtlı türler {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Alttürleme kuralı: yetkiler bir üst küme olduğunda `T with [A, B, C] <: T with [A, B]`.

### 2.8 Protokoller ve gerçeklemeler {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Gerçekleme bloğu — özelleştirme, varsayılan öğeler ve aksiyom kanıtlarını destekler *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (doğal impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Gerçeklenen protokolde bildirilen adlandırılmış bir aksiyomu yerine getirir *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* `implement` / `protocol` blokları içindeki ilişkili tür bağlaması.
   Üst düzey tür tanımları her zaman `is` kullanır; yalnızca ilişkili tür
   bağlamaları `=` kullanır. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Bağlamlar {#2-9-contexts}

#### Bağlam tanımları {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Çift türlü bağlam protokolleri {#dual-kind-context-protocols}

```ebnf
(* Birincil biçim *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternatif (tür tanımlarıyla tam simetri) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Bir bağlam protokolü **hem** bir tür kısıtı (`T: Logger`, 0 ns) **hem de**
enjekte edilebilir bir bağlam (`using [Logger]`, 5–30 ns) olarak kullanılabilir.

#### Bağlam tümcecikleri (`using [...]` sistemi — 5 biçim) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // dönüştürülmüş
        Logger as primary,                      // takma adlı
        Analytics if cfg.analytics_enabled,     // koşullu
        !Random,                                // negatif — Random'u yasaklar
    ]
{ ... }
```

#### Bağlam grupları ve `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // katman açılımı
provide Database = db;                              // deyim kapsamlı bağlama
provide Database = db in { fetch_user(id) };        // açık blok kapsamı
provide Db = prod_db, Logger = stderr_log { run() } // çoklu-provide bloğu
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* Yabancı bir bildirim `...` ile bitebilir; bu, `int open(const char *path, int oflag, ...)`
   gibi değişken sayıda argümanlı (variadic) C prototiplerini yansıtır. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Sınır sözleşmeleri *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

Her FFI sınırı **türlendirilmiş bir sözleşme** taşır — önkoşullar, sonkoşullar,
bellek etkisi ek açıklamaları, iş parçacığı güvenliği, hata protokolü ve
sahiplik aktarımı. Bkz. [FFI](/tr/docs/language/ffi).

### 2.11 İfadeler {#2-11-expressions}

Yukarıdan aşağıya öncelik merdiveni (en gevşek → en sıkı bağlama):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* sağa birleşmeli *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* demet dizini *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* yayılım *)

(* `as` sonek değildir: bir önek işleci ondan daha sıkı bağlanır, bu nedenle
   `-a as Int` ifadesi `(-a) as Int` olarak ayrıştırılır. *)
```

`x |> .method(args)` (`pipe_method_call`) sözdizimi `x.method(args)` biçimine açılır.

:::warning{title="Zincirleme karşılaştırmalar yok"}
`a < b < c` ifadesi `(a < b) < c` (sola birleşmeli) olarak ayrıştırılır — bir
tür hatasıdır. `a < b && b < c` kullanın. Dil bilgisi öngörülebilirlik için
Python tarzı zincirlemeleri bilinçli olarak reddeder.
:::

#### Yıkımlamalı atama {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Birincil ifadeler {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` yapısı `Log.note(...)` ifadesini adıyla çağrılabilir kılar;
`inject Log` ise sağlanan bağlam örneğini aktarmak veya saklamak üzere bir
değer olarak adlandırır.

#### Kontrol akışı {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let zincirleri *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### Kapamalar (Closures) {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Eşzamansız / yapılandırılmış eşzamanlılık {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Akış değişmezleri ve kavramalar {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Alıntılama / aşamalı meta-programlama {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* aşılan her aşama düzeyi için bir $ *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` hemen çevreleyen alıntıya (aşama `N - 1`); `$$var` bir üstüne (`N - 2`);
`$$$var` ise `N - 3` aşamasına eklenir ve bu böyle devam eder.

#### Niceleyiciler (belirtimler ve kanıtlar) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Üç biçim desteklenir: tür tabanlı (`x: Int`), koleksiyon tabanlı (`x in items`)
ve birleşik (`x: Int in 0..100 where x > 0`).

#### `typeof` ve örüntü testi {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* çalışma zamanı tür bilgisi *)

(* `is`, comparison_expr (§2.11) üretiminin bir seçeneğidir: karşılaştırma
   önceliğinde bağlanır ve sağında bir örüntü alır. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Örüntüler {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### Etkin örüntüler (F# tarzı) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* tam, parametresiz *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* kısmi, parametresiz *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* parametreli *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Tam örüntüler `Bool` döndürür; kısmi örüntüler çıkarım için `Maybe<T>`
döndürür.

### 2.13 Deyimler {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 Sabitler ve statikler {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Meta-programlama {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Makro çağrısı — yalnızca @ öneki *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Yerleşik derleme zamanı işlevleri *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

`@`-öneki ayrıştırma önceliği (ayrıştırıcı tarafından çözümlenir):
1. `@name item …` → `attribute_item`
2. `@builtin` (`builtin ∈ meta_function_name` olmak üzere) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. yalın `@name` → `at_literal`

Derleme zamanı `@name(...)` işlevlerinin tam kayıt defteri için bkz.
[Meta İşlevler](/tr/docs/reference/meta-functions).

### 2.16 Tür özellikleri (derleme zamanı içebakışı) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

Tür özellikleri, bildirilen yerleşim ve kimlik için kurallı yüzeydir.

### 2.17 Yerleşik işlevler (`!` soneki yok) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Bunlar makro değil, **işlevdir**. `!` sonekli makrolar olmadan olağan işlev
çağrısı sözdizimini kullanarak `print(f"x = {x}")` biçiminde yazın.
Bkz. [Yerleşik İşlevler](/tr/docs/reference/builtins).

### 2.18 Biçimsel kanıtlar ve doğrulama {#2-18-formal-proofs-and-verification}

```ebnf
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Kanıt kuyrukları kaşlı ayraçlı, yalın `proof ...` veya gövdesiz `;` olabilir.
   Kaşlı ayraçlı bir kanıt gövdesinde her iki ayraç da gereklidir (eksik `}` E029 hatasıdır). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Aksiyomlar modül kapsamında veya protokol gövdelerinin içinde yer alabilir;
   protokol gövdelerinde her `implement` noktasında `proof_clause` aracılığıyla
   yerine getirilen kanıt yükümlülüklerine dönüşürler (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                  , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;

(* Yapılandırılmış bir adımda, gruplanmamış noktalı virgül gerekçeyi sonlandırır;
   ara adımlar için virgül ya da parantezli/kaşlı ayraçlı bir taktik dizisi kullanın. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Taktik ifadeleri ve birleştiriciler — bkz. Doğrulama → Taktik DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Hesapsal kanıt zincirleri *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Hesapsal kanıt zincirine sahip örnek bir teorem:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## Katman 3 — Hata Kurtarma {#layer-3-error-recovery}

Araçların gerçeklemeler arasında tutarlı davranması için ayrıştırıcının kurtarma
stratejileri dil bilgisinde kodlanmıştır.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

Kurtarma noktaları: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Ayrıştırıcı bunlardan birine ulaşana kadar belirteçleri atlar ve
devam eder; hataları zincirleme biçimde çoğaltmadan kurtarma başına tek bir
tanı yayar.

---

## Çapraz başvurular {#cross-references}

| Şunu okumak istiyorsanız… | Bkz. |
|---|---|
| Bu üretimlerin anlaşılır anlatımı | [Dil → Sözdizimi](/tr/docs/language/syntax) |
| Tür sistemi yüzeyi | [Dil → Türler](/tr/docs/language/types), [İyileştirme türleri](/tr/docs/language/refinement-types), [Bağımlı türler](/tr/docs/language/dependent-types) |
| Derinlemesine örüntüler | [Dil → Örüntüler](/tr/docs/language/patterns) |
| İşlevler, sözleşmeler | [Dil → İşlevler](/tr/docs/language/functions) |
| Referanslar, CBGR | [Dil → Referanslar](/tr/docs/language/references), [CBGR](/tr/docs/language/cbgr) |
| Bağlam sistemi anlambilimi | [Dil → Bağlam sistemi](/tr/docs/language/context-system) |
| Async / nursery / select | [Dil → Eşzamansız](/tr/docs/language/async-concurrency) |
| Makro / alıntılama sistemi | [Dil → Meta-programlama](/tr/docs/language/meta/overview) |
| FFI sınır sözleşmeleri | [Dil → FFI](/tr/docs/language/ffi) |
| Kanıt DSL anlambilimi | [Doğrulama → Kanıtlar](/tr/docs/verification/proofs) |
| İşleç öncelik tablosu | [Başvuru → İşleçler](/tr/docs/reference/operators) |
| Tam anahtar sözcük dizini | [Başvuru → Anahtar sözcükler](/tr/docs/reference/keywords) |
| Öznitelik anlambilimi | [Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry) |

## Araçlar {#tooling}

Herhangi bir `.vr` kaynak dosyasını canlı ayrıştırıcı ve tür denetleyiciye
karşı `verum check` ile denetleyin:

```bash
verum check path/to/file.vr
```

Sözdizimi hataları tam belirteç aralığını ve beklenen dil bilgisi yapısını
bildirir. Makine tarafından okunabilir tam dil bilgisi kaynağını doğrudan
incelemek için derleyici deposundaki `grammar/verum.ebnf` dosyasını açın.
