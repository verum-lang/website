---
sidebar_position: 28
title: Tipos de Capacidade
description: "Atenuação de capacidades com segurança de tipos via T with [Read, Write, ...]."
locale: "pt-br"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/pt-br/docs/language/capability-types"
---

# Tipos de Capacidade {#capability-types}

Verum possui dois mecanismos complementares de injeção de dependência:

- **Contextos** (`using [Database, Logger]`) — *quais* recursos uma função precisa.
- **Capacidades** (`Database with [Read]`) — *o que* uma função tem permissão para fazer com um recurso que ela já possui.

Tipos de capacidade restringem a API efetiva de um tipo no nível de tipos, antes de qualquer local de chamada. Um `Database with [Read]` **não pode** chamar `.write(...)` — não por causa de uma verificação em tempo de execução, mas porque a resolução de métodos se recusa a encontrar o símbolo.

## Início rápido {#quick-start}

Expresse hoje uma fronteira explícita de capacidades usando `context`, `using [...]` e `provide`:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## As três camadas de capacidade comparadas {#three-capability-layers-compared}

| Mecanismo | Sintaxe / Módulo | Aplicado quando | O que controla |
|---|---|---|---|
| **Sistema de Contextos (DI)** | `using [Database, Logger]` + `provide` | Ligação em tempo de compilação + consulta local à tarefa | *Quais* dependências de serviço uma função pode alcançar |
| **Tipos de capacidade** | `Database with [Read]` | Resolução de métodos em tempo de compilação (0 ns) | *Quais operações* ficam visíveis em um handle já em escopo (apenas atenuação) |
| **`epoch_caps` do CBGR e `PermissionRouter`** | Bits de capacidade de `ThinRef` / `core.security.permission` | Verificação de fronteira de memória/SO em tempo de execução | Direitos de leitura/escrita/delegação do ponteiro e política de recursos do SO hospedeiro |

## Sintaxe {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Exemplo:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) funciona (a capacidade Read fornece .query)
    // db.write(...) é rejeitado na verificação de tipos
}
```

## O vocabulário integrado de capacidades {#the-built-in-capability-vocabulary}

Da gramática:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Qualquer `identifier` pode servir como uma capacidade personalizada, de modo que o código do usuário não fica restrito à lista integrada — as capacidades integradas são apenas as convenções conhecidas pelo compilador que a biblioteca padrão utiliza.

## Subtipagem {#subtyping}

Um tipo de capacidade com um **superconjunto** de capacidades é subtipo de um com menos capacidades:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Listas de capacidades devem conter pelo menos uma capacidade — um `T with []` vazio é rejeitado pelo analisador sintático com `error<E076>` (use simplesmente `T` quando nenhum qualificador de capacidade for necessário).

Essa é a base da **atenuação automática** nos locais de chamada. Você nunca escreve uma conversão — o compilador verifica que quaisquer capacidades exigidas pelo *callee* sejam um subconjunto daquelas fornecidas pelo chamador.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // chama fn log_stats(db: Database with [Read])
    migrate(db);        // chama fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // chama fn purge(db: Database with [Admin])
}
```

Todas as três chamadas internas recebem um subtipo do que exigem.

## Composição via união {#composition-via-union}

Um único item de capacidade pode ser uma **união** com `|`, significando «qualquer uma dessas capacidades basta»:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` é uma única posição de capacidade satisfeita por qualquer uma das duas. A união em uma lista de capacidades é distinta de listar duas capacidades separadas:

```verum
[Read | Execute]       // uma posição, uma das duas exigida
[Read, Execute]        // duas posições, ambas exigidas
```

:::caution{title="A forma de união ainda não compila"}

A forma com vírgula está implementada; a forma de união não está. `Resource with [Read, Execute]` é analisada sintaticamente, `Resource with [Read | Execute]` relata `unclosed delimiter ']'` — o analisador sintático lê um identificador por posição de capacidade e para no `|`. A alternância está na gramática (`capability_or_expr`), portanto trata-se de uma lacuna no analisador sintático, não de uma decisão contra o recurso.
Escreva o requisito como uma lista separada por vírgulas, ou como duas sobrecargas, até que isso chegue.

:::

## Declarando tipos refinados {#declaring-refined-types}

Use `type` para nomear uma atenuação específica:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="A atenuação é imposta, e o nome é um identificador simples"}
`with [...]` é real e IMPOSTO — uma chamada a um método que a atenuação remove é recusada:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Um nome de declaração agrupado com ponto — `type File.Read is ...` — não está disponível: `type_def` recebe um `identifier` simples, não um caminho (`grammar/verum.ebnf`), e o analisador sintático concorda, relatando `error<E044>: expected `is` keyword in type definition`. Prefixe em vez de agrupar — `FileRead`, `DatabaseReadOnly`, `DbAdmin` — que é o que `core/` e `core-tests/` já escrevem.
:::

O prefixo é apenas uma convenção de nomenclatura; ele não tem significado em tempo de execução. O que carrega o significado é a lista de capacidades.

Um limite de função pode então falar pelo nome restrito:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Interação com o sistema de contextos {#interaction-with-the-context-system}

Contextos (`using [...]`) e tipos com capacidades atenuadas (`T with [...]`) compõem-se ortogonalmente: requisite o contexto em `using [...]` (opcionalmente transformando-o por meio de um método de contexto como `Database.readonly()`) e passe valores qualificados por capacidades através de parâmetros tipados:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger e Analytics condicional injetados via `using` (DI)
    // `db` é restringido no nível de tipos via `with [Read]`
}
```

Observe que `with [...]` é um qualificador de expressão de tipo e não é analisado sintaticamente diretamente dentro de uma cláusula `using [...]`; restrinja contextos injetados por meio de um método de contexto transformado (por ex., `using [Database.readonly()]`) ou passando um parâmetro de tipo qualificado por capacidade.

## Protocolos da stdlib que respeitam capacidades {#stdlib-protocols-that-respect-capabilities}

Protocolos na biblioteca padrão são genéricos sobre sua demanda de capacidade. O padrão comum:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Uma `Mutation` não pode aceitar um `DatabaseReadOnly` — a restrição do protocolo proíbe isso.

## Verificações de capacidade em fronteiras {#capability-assertion-at-call-sites}

Dentro de código Verum normal, a verificação de capacidades é puramente estática — tipos de
parâmetros de função (`db: Database with [Read, Write]`) impõem a atenuação em
tempo de compilação sem nenhuma macro ou conversão em tempo de execução.

Em fronteiras sem tipo (como handles FFI ou descritores externos), envolva a
fronteira em um construtor verificado que valida as permissões e retorna um
`Result` carregando o tipo de capacidade restringido:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Uma vez construído, a relação estática de subtipos propaga o conjunto de capacidades
por todas as chamadas a jusante automaticamente.

## Relação com `&T`, `&mut T` e níveis {#relationship-with-t-mut-t-and-tiers}

A atenuação de capacidades é independente dos níveis de referência. Você pode combiná-los livremente:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Quando a lista de capacidades estiver em um alvo de referência, coloque entre parênteses: `&(T with [R])`. A forma sem parênteses `&T with [R]` é analisada como «referência para T, então estende com [R]» — duas posições sintáticas diferentes, mesmo efeito líquido, mas parênteses explícitos são preferíveis.

## Exemplos {#examples}

### Manipulador de arquivo somente leitura {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) é um erro de tipo aqui.
}
```

### Migração exclusiva para administradores {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Um chamador não administrador **nem sequer consegue nomear o tipo do argumento da função** sem ter `[Read, Write, Admin]` em escopo; tipos de capacidade expõem falhas de privilégio no limite da função.

### Logger mínimo seguro contra autenticação {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Presume-se que Logger possa carregar [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() é um erro de tipo
}
```

## Gramática {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Veja também {#see-also}

- **[Sistema de Contextos](/pt-br/docs/language/context-system)** — `using [...]`, DI.
- **[Referências](/pt-br/docs/language/references)** — referências de três níveis.
- **[Tipos](/pt-br/docs/language/types)** — onde os tipos de capacidade se encaixam na gramática de tipos.
- **[`stdlib/security`](/pt-br/docs/stdlib/security)** — primitivos cientes de capacidade.
