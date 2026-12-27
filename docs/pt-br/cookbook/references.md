---
title: "Quando usar &checked T vs &T vs &unsafe T"
description: Três níveis de referência, uma decisão.
locale: "pt-br"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/pt-br/docs/cookbook/references"
---

# Níveis de referência — um fluxograma de decisão {#reference-tiers-a-decision-flowchart}

**Nesta ordem, pergunte a si mesmo:**

### 1. Eu me importo com os 1,2–1,7 ns por desreferência? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Não** → use `&T`. Padrão para mais de 90% do código.
- **Sim** → continue.

### 2. O compilador consegue provar que a referência nunca sobrevive ao seu alvo? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Sim, automaticamente** — a análise de escape promove `&T` para `&checked T`.
  Custo: 0 ns. Você não precisa fazer nada.
- **Sim, mas quero garantir isso** — peça `&checked T`
  explicitamente. Se a análise de escape não conseguir provar que não há escape, o compilador
  recusa a promoção em vez de recorrer silenciosamente a uma verificação em tempo de execução.
- **Não, e estou disposto a provar eu mesmo** → `&unsafe T`.

### 3. Caso contrário {#3-otherwise}

`&T`. A **1,2–1,7 ns** (bem dentro da meta de 15 ns), a verificação é
invisível em praticamente todo código.

## Início rápido {#quick-start}

Use referências padrão `&T` para APIs comuns e `&checked T` explícito quando
quiser verificação de escape em tempo de compilação com zero sobrecarga:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Comparação dos três níveis {#three-tier-comparison}

| Nível | Sintaxe | Custo por desreferência | Autoridade de segurança | Gatilhos típicos / casos de uso |
|---|---|---|---|---|
| **Nível 0** | `&T` / `&mut T` | ~1,2–1,7 ns (meta &lt; 15 ns) | Verificação de geração + época CBGR em tempo de execução | Padrão para mais de 90% do código; referências armazenadas em coleções, retornadas ou que cruzam fronteiras opacas |
| **Nível 1** | `&checked T` / `&checked mut T` | 0 ns | Análise de escape em tempo de compilação | Laços internos críticos e kernels numéricos em que você quer um erro de compilação se um empréstimo escapar acidentalmente |
| **Nível 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Prova `// SAFETY:` documentada pelo chamador | Fronteiras FFI, alocadores personalizados em `core.mem` e estruturas de dados livres de trava verificadas |

---

## Caso padrão {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // desreferência verificada por CBGR
}
```

Em 95% das vezes é isso que você quer. A análise de escape normalmente
elimina a verificação durante a compilação AOT.

---

## `&checked T` explícito {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Use `&checked T` quando:

- A função está em um caminho crítico de desempenho (confirmado por profiling).
- Você quer que o compilador recuse código que exigiria verificações em tempo de execução.
- O chamador naturalmente mantém uma referência durante toda a chamada
  (local na pilha, sem armazenamento intermediário).

Quando a análise de escape não consegue estabelecer que uma referência `&checked T`
permanece dentro do tempo de vida do seu alvo — por exemplo, se ela é armazenada em um
campo mutável, escapa do escopo ou atravessa uma fronteira opaca — o
compilador recusa a promoção. Mantenha `&T` nesses pontos, reestruture o
código para evitar o escape do empréstimo ou use `&unsafe T` com um
argumento de segurança explícito. Veja [ferramentas → LSP](/pt-br/docs/tooling/lsp#diagnostics) para saber
como os diagnósticos do compilador são apresentados.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: os chamadores garantem que dst.len() >= src.len() e que as
    // regiões não se sobrepõem.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Use `&unsafe T` quando:

- Estiver escrevendo wrappers FFI — os ponteiros vêm de código C.
- Estiver implementando primitivas em `core.mem`.
- Você precisa de custo zero E o compilador não consegue provar a segurança E você consegue
  articular por que é seguro em um comentário.

Todo uso de `&unsafe T` deve ser justificado. Convenção:

```verum
// SAFETY: <a invariante na qual você se apoia e como ela é garantida>.
let out: &unsafe T = ...;
```

---

## Inspeção de promoção {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Nível 0** = `&T` com verificação CBGR em tempo de execução.
- **Nível 1** = `&checked T` (explícito ou promovido automaticamente).
- **Nível 2** = `&unsafe T`.

Uma baixa taxa de promoção em uma função quente significa que o compilador precisou manter
a verificação. Investigue — os motivos comuns relatados por `--escape` incluem:

- A referência escapa do escopo ou é armazenada em um campo mutável.
- Ela atravessa uma fronteira de async/await ou de tratamento de exceções.
- Ela é passada para uma função externa ou fronteira opaca (closures,
  objetos de protocolo).
- A alocação não domina todos os usos ou a confiança cai abaixo do
  limiar de promoção.

---

## Idiomas {#idioms}

### Empréstimo de curta duração em um laço {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item é &Item, promovido
    process(item);
}
```

Quase sempre um `&checked` de custo zero.

### Referência armazenada → prefira deter a posse {#stored-reference-own-it-instead}

```verum
// Faz o parsing, mas o `'a` é descartado — não promete nada
type Cache<'a> is { data: &'a Map<Key, Value> };

// Diga o que você quer dizer: o registro detém um handle com contagem de referências
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` armazena um handle no heap com contagem de referências; `&T` carrega uma
`ThinRef` de 16 bytes (ponteiro + geração + época/capacidades) ou uma
`FatRef` de 32 bytes. Para registros de longa duração, deter um `Shared<T>` expressa a
fronteira de posse com clareza e evita manter referências no Nível 0.

### Métodos encadeados {#chained-methods}

```verum
user.address.city.name       // cada desreferência `.` custa 1,2–1,7 ns a menos que seja promovida
```

O otimizador normalmente colapsa verificações CBGR adjacentes em uma única
validação no início da cadeia.

---

## Veja também {#see-also}

- **[Linguagem → CBGR](/pt-br/docs/language/cbgr)** — como a verificação funciona.
- **[Arquitetura → Internos do CBGR](/pt-br/docs/architecture/cbgr-internals)**
  — estruturas de dados, análise de escape e algoritmo de promoção.
- **[Desempenho](/pt-br/docs/guides/performance)** — quando até 1,2–1,7 ns importam.
