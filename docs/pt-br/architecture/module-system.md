---
sidebar_position: 17
title: Sistema de módulos
description: "Como o carregador, o registro, os alocadores de IDs, as regras de palavras-chave e a resolução de métodos cooperam nas compilações do Verum."
locale: "pt-br"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/pt-br/docs/architecture/module-system"
---

# Sistema de módulos {#module-system}

O subsistema de módulos é a única fonte de verdade para resolver caminhos
pontilhados como `core.mesh.xds.resources` em (a) um arquivo concreto em disco
e (b) um conjunto estável de itens exportados visíveis aos importadores. Três
invariantes interligadas precisam ser mantidas para que isso esteja correto:

1. **Uma chave canônica por módulo.** Um determinado arquivo-fonte deve ser
   endereçável por exatamente um caminho pontilhado após a canonização,
   independentemente de qual forma de importação o alcançou.
2. **Um `ModuleId` por módulo.** Mesmo que múltiplos subsistemas
   solicitem de forma independente a resolução do mesmo módulo, todos eles devem
   concordar com o mesmo `ModuleId` numérico.
3. **Um `ModuleRegistry` por compilação.** Pode haver múltiplas
   *visões* do registro (por meio de manipuladores `Shared<RwLock<…>>`),
   mas o estado por trás delas deve ser um único registro autoritativo.

Violar qualquer uma das três produz a mesma classe de sintoma:
avisos `Conflicting export: 'X' already exported from ModuleId(Y)`
em que o mesmo nome e o mesmo arquivo-fonte aparecem duas vezes sob
IDs diferentes.

## Início rápido {#quick-start}

Monte `core.collections.map.Map` explicitamente e execute um contador de palavras autocontido resolvido pelo registro canônico de módulos do Verum:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Os três subsistemas {#the-three-subsystems}

| Subsistema | Crate | Papel |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | Encontra arquivos `.vr` em disco, analisa sintaticamente e armazena ASTs em cache |
| `ModuleRegistry` | `verum_modules` | Detém os `ModuleInfo` carregados + alocação de IDs |
| `Session` | `verum_compiler` | Detém o registro autoritativo + alocadores de IDs |

Cada compilação é ancorada por uma única `Session`. Todo carregador e
todo consumidor a jusante (inferência de tipos, geração de código VBC, verificação)
lê através dos manipuladores da sessão.

## Canonização — garantindo a invariante #1 {#canonicalisation-ensuring-invariant-1}

O mesmo arquivo pode aparecer sob dois caminhos pontilhados:

- A forma *absoluta* declarada no código-fonte:
  `module core.mesh.xds.resources;`
- A forma *relativa* derivada do sistema de arquivos (a raiz do carregador
  é `core/`, portanto a chave derivada do sistema de arquivos é `mesh.xds.resources`).

Ambas devem resolver para a mesma chave. Definir `cog_name` em
`ModuleLoader` e `ModuleRegistry` impõe isso: qualquer caminho cujo
primeiro segmento coincida com o nome do cog é canonizado removendo
esse segmento. `CompilationPipeline::new_core` e `CompilationPipeline::new` ambos fixam
`cog_name = "core"` no registro de escopo da sessão e em cada carregador
derivado da sessão, de modo que cada carregador enxerga a mesma
regra de canonização.

## Alocação unificada de IDs — garantindo as invariantes #2 e #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

A alocação de `FileId` e `ModuleId` pertence centralmente à `Session`
para que carregadores independentes nunca gerem IDs em colisão:

- `Session` detém:
  - `next_file_id: Shared<AtomicU32>` — o alocador autoritativo de `FileId`.
  - O manipulador autoritativo de `ModuleRegistry`, que detém
    `ModuleRegistry::next_id: Shared<AtomicU32>` para alocação de
    `ModuleId`.
- `ModuleLoader` mantém contadores separados `next_file_id` e
  `next_module_id`, e aceita alocadores compartilhados via
  `set_file_id_allocator` e `set_module_id_allocator`.
- `Session::create_module_loader` conecta ambos os alocadores compartilhados em
  cada carregador que cria.
- `Session::module_id_allocator()` e `Session::file_id_allocator()`
  entregam os manipuladores `Shared<AtomicU32>` para carregadores secundários
  criados em outro lugar (como o `lazy_resolver` de `CompilationPipeline::new`).

A regra prática: **todo `ModuleLoader` criado durante uma
compilação deve ser construído via
`session.create_module_loader()` ou deve anexar ambos os alocadores
explicitamente por meio dos setters**. Chamar `ModuleLoader::new(path)`
isoladamente cria contadores privados e viola a invariante #2.

## Um registro, não um clone — invariante #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` tem tipo
`Shared<parking_lot::RwLock<ModuleRegistry>>` — o mesmo tipo de manipulador
que `Session` detém. `TypeChecker::set_module_registry` clona o
manipulador compartilhado (um incremento na contagem de referências) em vez de clonar o
conteúdo do registro, de modo que módulos carregados preguiçosamente e registrados através da
sessão ficam imediatamente visíveis à verificação de tipos sem desvio de
retrato.

## Deduplicação de exportações — a outra metade {#export-deduplication-the-other-half}

Com as invariantes #1–#3 mantidas, `ExportTable::add_export` consegue
deduplicar corretamente. Sua regra:

- Mesmo nome + mesmo tipo de item + mesmo `source_module` → sem efeito (deduplicação
  de reexportação).
- Mesmo nome + um `Module`, um não-`Module` → o não-módulo vence
  (por exemplo, `public module panic;` + `public mount .panic.panic;`).
- Mesmo nome + `Type` vs `Function` + **mesmo** `source_module` →
  uma *colisão de espaço de nomes entre variante e tipo* dentro de um módulo.
  Emite um diagnóstico direcionado:

  > o construtor de variante `Cluster` colide com `type Cluster`
  > declarado no mesmo módulo — variantes são achatadas no espaço de
  > nomes do módulo pai; renomeie a variante ou o tipo

- Caso contrário → conflito **real**. `source_module` diferente com
  o mesmo nome e tipo de item significa que dois módulos verdadeiramente diferentes
  exportam o mesmo nome; o escopo do importador não consegue desambiguar. Emite:

  > exportação conflitante: `Cluster` já exportado como tipo a partir de
  > `ModuleId(N)`; ambos os lados resolvem para o mesmo nome no
  > escopo importador — renomeie um deles ou isole um atrás de uma
  > reexportação não pública

:::caution{title="O que esta regra não cobre"}

Leia a última cláusula literalmente: *ambos os lados resolvem para o mesmo nome no
**escopo importador***. O conflito é levantado quando um importador seria
ambíguo — não quando dois módulos meramente declaram o mesmo nome.

Verificado em uma biblioteca padrão de três módulos em que dois módulos
declaram `public type S` cada e um terceiro usa o nome simples sem montar
nenhum dos dois: a compilação emite **zero** diagnósticos de exportação conflitante e
conclui. Nada na camada de declaração se opõe.

O que acontece em vez disso ocorre uma camada abaixo, na tabela de tipos, e é
silencioso. Essa tabela indexa a identidade pelo par *(nome simples, categoria)* — sua
própria verificação de consistência afirma que duas entradas com o mesmo nome e
categoria devem compartilhar um único id — portanto, dois registros homônimos não são
um conflito ali, mas um único tipo registrado duas vezes. Qual declaração sobrevive
tem sido decidido por regras diferentes para metades diferentes do tipo: o id pela
última reivindicação, o layout de campos pelo primeiro registro. Um módulo
poderia receber seu próprio construtor emitindo a contagem de campos de outro módulo.

Para inspecionar nomes de tipos repetidos entre módulos da biblioteca padrão:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

O padrão pula modificadores de tipo opcionais (`affine`, `linear`, `unique`,
`shared`) antes do nome do tipo, exige `is` para que declarações de tipo associado em
protocolo (`type Item;`) sejam excluídas, e casa com um identificador de tipo iniciado
por maiúscula.

Uma colisão cujas duas declarações não compartilham nenhum nome de campo falha ruidosamente no
local de emissão, onde o compilador se recusa a adivinhar um deslocamento de campo desconhecido.
Uma colisão que compartilha um nome de campo é o subconjunto silencioso,
porque o nome *está* presente no layout sobrevivente no índice errado.

:::

## Privacidade no fallback de travessia da AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` impõe `Visibility::Public` ao
percorrer a AST de um módulo no fallback da tabela de exportação. Declarações privadas
permanecem invisíveis para importadores, correspondendo à tabela explícita de exportações e
impedindo que referências transitivas a tipos privados vazem para o escopo de um importador.

## Resumo das invariantes {#invariant-summary}

| Modo de falha prevenido | Causa raiz | Mecanismo de imposição |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` entre IDs distintos | Alocadores de ID paralelos | Contadores unificados em `Session` |
| Mesmo arquivo registrado duas vezes | Prefixo de cog não canonizado | Remoção de `cog_name` |
| `type not found: Y` ao resolver `type X { Y }` importado | Vazamento de visibilidade de tipo privado | Travessia da AST restrita a públicos |
| Conjunto de módulos obsoleto no verificador de tipos após carregamento preguiçoso | Retratos clonados de registro | Manipulador compartilhado `RwLock<ModuleRegistry>` |

## Unicidade de nomes de tipos públicos — contrato da tabela de variantes {#public-type-name-uniqueness-variant-table-contract}

A tabela de construtores de variantes que sustenta cada casamento de padrão de tipo soma
é indexada por **nome simples**, não por caminho qualificado. Duas declarações
`public type Foo is …` co-ativas na mesma configuração de compilação
registram ambas suas variantes sob a mesma chave `Foo`;
o segundo registro sombreia silenciosamente as variantes do primeiro,
emergindo mais tarde em tempo de execução como pânicos *"method `Foo.X` not found"*
longe do local da redeclaração.

Uma catraca em toda a stdlib impõe unicidade em todo o diretório `core/`.
A verificação é ciente de `@cfg` — tipos atrás de atributos
`@cfg(...)` mutuamente exclusivos (`target_os`, `target_arch`, `runtime`)
**não** colidem e podem compartilhar um nome simples. Quando implementações paralelas
entre variantes de cfg são genuinamente necessárias, coloque cada uma
atrás de seu próprio `@cfg(...)` e reutilize o mesmo nome simples.

Disciplina de nomenclatura usada em `core/` quando duas implementações precisam de
tipos distintos sob o mesmo nome conceitual:

  * **Prefixo de domínio** na implementação que é mais local /
    menos canônica; a implementação de alcance mais amplo mantém o
    nome simples. Exemplo: o `core.database.common.error.DbError` transversal a fornecedores
    mantém `DbError`; o nativo do SQLite em
    `core.database.sqlite.native.l7_api.database` torna-se
    `SqliteApiDbError`.

  * **Prefixo de fornecedor** para protocolos de fio: `Pg…` (Postgres),
    `My…` (MySQL). Exemplo: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Prefixo de camada** para tipos nativos do sqlite:
    `Sqlite…` para a superfície de API de alto nível (por exemplo, `SqliteValue` —
    o tipo de célula), `SqliteApi…` para superfícies de API C
    (por exemplo, `SqliteApiValue`, `SqliteApiDbError`),
    `SqliteStat…` para `sqlite3_stmt_status` / tipos de contadores
    (por exemplo, `SqliteStatStmtKind`).

  * **Sufixo funcional** para tipos marcadores: `…Mode` para
    marcadores de modo de transação
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Nome canônico** permanece com o tipo de alcance mais amplo:
    `Frame` → `core.term.render.frame` (Frame de renderização TUI, central
    para a Camada 3 de terminal); `core.database.postgres.wire.frame`
    torna-se `PgFrame`.

## Palavras-chave reservadas e nomes de parâmetros {#reserved-keywords-and-parameter-names}

Em `grammar/verum.ebnf`, apenas **3 palavras-chave centrais** são reservadas incondicionalmente
em toda a gramática: `let`, `fn` e `is`.

Em **posições de vinculação e parâmetro** (`let <name> = ...`, `fn f(<name>: T)`
e vinculações de padrão), o analisador sintático (`verum_fast_parser::pattern`) recusa
**54 tokens de palavra-chave no total**: as **3 palavras-chave centrais reservadas** (`let`, `fn`,
`is`) mais **51 palavras-chave adicionais**:

- **45 tokens adicionais recusados por `is_reserved_keyword_token` com `E071`**:
  palavras-chave de fluxo de controle (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), palavras-chave de declaração e modificadores (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`) e palavras reservadas pelo
  analisador léxico (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  Usar qualquer uma dessas em uma posição de vinculação emite um diagnóstico direcionado:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 tokens com significado fixo não vinculante em posição de padrão**:
  `mut`, `ref`, `true`, `false`, `self` e `Self`.

As demais palavras-chave contextuais (como `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant` e palavras-chave de DSL de provas) são
aceitas como identificadores de vinculação e de parâmetro onde não houver ambiguidade. Veja
**[Referência → Palavras-chave](/pt-br/docs/reference/keywords)** para a classificação completa de
palavras-chave.

## Literais de string de bytes em padrões {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` é suportado diretamente:
o analisador léxico produz `TokenKind::ByteString` e o analisador de padrões trata disso
em `parse_literal_pattern` e no despacho de literal ou intervalo.

## Desreferenciação automática de ponteiros inteligentes em alvo de atribuição {#smart-pointer-auto-deref-on-assignment-target}

Atribuição de campos através de receptores de ponteiros inteligentes (`g.val = 100` onde
`g: MutexGuard<Inner>`) segue as mesmas regras de desreferenciação automática das leituras de campo.

O ramo de campo de `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
percorre a cadeia de tipos associados `Deref.Target` via
`protocol_checker.try_find_associated_type(ty, "Target")`
até que apareça um tipo com o campo solicitado (ou nenhum outro `Target` esteja
definido), limitado a 8 saltos. As declarações de protocolo `Deref`/`DerefMut` da stdlib
são a única fonte de verdade — nenhuma lista fixa de ponteiros inteligentes. Cadeias compõem-se
naturalmente: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Escopo de parâmetros de tipo em nível de método de protocolo {#protocol-method-level-type-param-scoping}

Uma declaração de protocolo como

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

possui duas camadas de genéricos em jogo quando uma implementação se registra:

- parâmetros no nível da impl (por exemplo, `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- parâmetros no nível do método (`B`, `F` em `map`)

Se as duas camadas compartilharem a mesma grafia (`F` é um exemplo comum),
três proteções devem cooperar para mantê-las estruturalmente distintas:

1. **No momento do registro do protocolo**, cada genérico no nível de método é
   vinculado a uma `TypeVar` nova em um escopo dedicado. Sem isso,
   `fn map<B, F>` rebaixa com `Type::Named("B")` / `Type::Named("F")`
   em vez de `Type::Var(fresh)` — que então não pode ser desambiguado
   de referências livres de mesmo nome no escopo da impl.

2. **`ProtocolMethod.type_param_names`** registra a lista de
   nomes genéricos no nível de método. Isso não é usado no nível de fio
   da definição do protocolo em si, mas é lido durante qualquer
   substituição subsequente na assinatura do método.

3. **`lookup_all_protocol_methods`** poda os nomes no nível de método
   do `subst_map` no nível da impl antes de chamar
   `substitute_type_params`. Isso evita que uma vinculação no nível da impl
   indexada por `Named` capture uma referência no nível de método indexada por
   `Named` com a mesma grafia.

`generalize_ordered` foi fortalecida de forma semelhante: uma nova variante
`generalize_with_vars` recebe diretamente a lista ordenada de
`TypeVar`s, sem consulta baseada em nome, para casos (como
`register_impl_block`) em que o chamador já detém tanto as `TypeVar`s
no nível da impl quanto as no nível de método e deseja garantias de
alinhamento posicional.

### Reordenação por alinhamento posicional {#positional-alignment-reordering}

Quando uma impl declara mais parâmetros de tipo do que o `for_type`
menciona, os extras devem ser posicionados APÓS os espaços de
alinhamento posicional. Exemplo:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Ordem de declaração: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — apenas 2 posições.
- `receiver.args.len()` em qualquer local de chamada = 2.

Se `scheme.vars` for armazenado na ordem de declaração, `bind_limit = 2`
vincula `receiver.args[0]` a `I` e `receiver.args[1]` a `B` —
exatamente errado: a posição de `F` é pulada e `B` é contaminado com
o tipo da closure. `Maybe<B>` então emerge como
`Maybe<fn(Int) -> Int>` nas chamadas a `.next()`, e o código do usuário
falha com um enganoso "expected Int, found fn(Int) -> Int".

Correção: no momento da formação do esquema, particionar as `TypeVar`s no nível
da impl conforme apareçam ou não em `for_type.free_vars()`:

1. **Primeiro bloco** — `TypeVar`s da impl PRESENTES em `for_type`, na ordem de
   declaração. `receiver.args` vinculam-se posicionalmente aqui.
2. **Segundo bloco** — `TypeVar`s da impl AUSENTES em `for_type`. Deixadas livres;
   inferidas a partir de restrições / unificação durante a chamada real.
3. **Terceiro bloco** — `TypeVar`s no nível do método (o próprio `<U>` do método).

`impl_var_count` armazena o tamanho do primeiro bloco — assim
`bind_limit = impl_var_count` alinha-se com `receiver.args.len()`.
Aplicado tanto no ramo `Inherent` quanto no `Protocol` de
`register_impl_block_inner`.

Cobertura de regressão:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — o reprodutor
`once_with(|| 5).map(|x| x*10).next()`.

## Receptores de ponteiros inteligentes chamando métodos de protocolo {#smart-pointer-receivers-calling-protocol-methods}

### Cascata de desreferenciação automática na entrada da resolução de métodos {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` percorre a cadeia `Deref.Target` do receptor
(limitada a 8 saltos) antes de executar a busca de método.
A cascata para assim que o nível atual detém o método — portanto `mutex.lock()`
ainda se vincula a `Mutex`, não ao `T` interno. Quando um desembrulhamento produz
um `Type::DynProtocol` (intrinsecamente sem tamanho fixo), o receptor é envolvido em
`&dyn ...` porque `dyn-protocol` deve viver atrás de uma referência para servir como
receptor de método válido.

O auxiliar `type_or_dyn_has_method` responde estruturalmente "este tipo detém o
método aqui?" sem tratamento especial para nenhum tipo de ponteiro inteligente — ele
consulta a tabela de métodos inerentes, o conjunto de implementações de protocolo e
(para `dyn-protocol`) as declarações de protocolo. Nenhuma lista fixa de
`Heap`/`Shared`/`MutexGuard`: as declarações de tipo associado `Deref.Target` da stdlib
conduzem a cascata inteiramente.

### Busca de métodos de dyn-protocol {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` agora trata
`Type::DynProtocol { bounds }` como um receptor de primeira classe: quando
nenhuma implementação concreta está registrada (como sempre ocorre para um
`dyn` puro), as assinaturas de métodos são servidas diretamente de cada
`ProtocolDecl.methods` dos protocolos restritores. Isso espelha como
`(&dyn Protocol).method(...)` sempre despachou; o tipo `dyn-protocol` agora é um
cidadão de primeira classe no caminho de busca.

### Fallback diagnóstico {#diagnostic-fallback}

O despacho direto de `Heap<dyn P>.method()` está totalmente conectado através
da cascata + resolução pós-cascata (abaixo). A dica residual `MethodNotFound`
permanece como rede de segurança: quando uma condição a montante impede que a
cascata propague em um local de chamada específico, o usuário recebe um ponteiro
para a solução alternativa de desreferenciação explícita em vez de um silencioso
"no method named …":

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Sob condições normais esse diagnóstico não dispara mais para
`Heap<dyn P>` / `Shared<dyn P>`; sua presença na saída indica um bug na
cascata e deve ser reportada.

### Resolução de dyn-protocol pós-cascata {#post-cascade-dyn-protocol-resolution}

A cascata chega a `&dyn P` para `Heap<dyn P>` / `Shared<dyn P>`, mas o ramo
**inicial** de `DynProtocol` (que casa com receptores `DynProtocol` puros)
executa antes da cascata, de modo que formas encapsuladas não o alcançariam de
outra maneira. Uma resolução **pós-cascata** espelha o ramo inicial:

1. Retirar uma camada de referência (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) de `recv_ty`.
2. Se o tipo descascado for `Type::DynProtocol { bounds, .. }`,
   iterar sobre `bounds` e servir o método a partir de
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Verificar os tipos dos argumentos e retornar o tipo de método do protocolo.

Combinada com a cascata, isso fecha a cadeia completa:

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` da mesma forma retira uma camada de referência para que
a condição de parada da cascata concorde com o resolvedor pós-cascata: se `&dyn P`
já detém o método, a cascata para em vez de percorrer infrutiferamente outros alvos.

Cobertura de regressão:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` cobre todas as três
formas — `Heap<dyn P>`, `Shared<dyn P>` e `&dyn P` direto.
