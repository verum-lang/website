---
title: derive 매크로 작성하기
description: "프로토콜 구현을 생성하는 작은 `meta fn`입니다."
locale: "ko"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/ko/docs/cookbook/write-a-derive"
---

# derive 매크로 작성하기 {#writing-a-derive}

레코드의 모든 필드를 출력하는 `Display` 구현인 `@derive(DisplayAll)`을
만들어 봅니다.

### 매크로 {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name}",
            MetaSpan.call_site(),
        );
    }

    quote {
        implement Display for ${name} {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write_str(&f"${lift(name)} {{")?;
                $[for (i, field) in fields.iter().enumerate() {
                    $[if i > 0 {
                        f.write_str(&", ")?;
                    }]
                    f.write_str(&${lift(field.name.clone())})?;
                    f.write_str(&": ")?;
                    self.${field.name}.fmt(f)?;
                }]
                f.write_str(&"}")?;
                Result.Ok(())
            }
        }
    }
}
```

### 사용하기 {#using-it}

```verum
mount self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice", email: "a@b.c" };
    print(f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### 동작 방식 {#how-it-works}

**`public meta fn`**은 추가적인 매크로 선언 속성 없이도 컴파일 타임 함수를
직접 표시합니다.

**`using [TypeInfo, AstAccess, CompileDiag]`**는 필요한 컴파일러 제공
기능 컨텍스트 세 가지를 선언합니다:

- `TypeInfo`: 타입의 이름과 필드를 읽습니다.
- `AstAccess`: `quote`로 생성된 토큰을 구성합니다.
- `CompileDiag`: `MetaSpan.call_site()`나 `field.span` 같은 `MetaSpan`을
  전달하여 컴파일 타임 진단(`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`,
  `emit_help(message, span)`)을 내보냅니다.

**`TypeInfo.fields_of<T>()`**는 `List<FieldInfo>`를 반환하며, 각 항목은
`.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`, `.is_mutable`,
`.attributes`, `.doc`, `.span`을 가집니다.

**`quote { … }`**는 위생적(hygienic)입니다. 보간 형태는 다음과 같습니다.

- `${expr}` — `expr`의 결과(`TokenStream`)를 삽입합니다.
- `$var` — `${var}`의 축약형입니다.
- `$[for x in iter { … }]` — 반복문입니다.
- `$[if cond { … }]` — 조건문입니다.
- `lift(v)` — 컴파일 타임 값(`Text`, `Int` 등)을 삽입 가능한 토큰으로 변환합니다.

### 확장 디버깅 {#debugging-the-expansion}

`verum expand-macros` 명령이나 독립 실행형 매크로 확장 덤프 도구는
없습니다. 컴파일러 진단(`CompileDiag`)을 활용하고 `verum check` 및
`verum run`으로 결과 선언의 동작을 확인하십시오.

### 더 실용적인 예 — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;

public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        quote {
            public fn ${f.name}(&self) -> ${f.type_name} {
                self.${f.name}.clone()
            }
        }
    }).collect();

    quote {
        implement ${name} {
            $[for g in getters { ${g} }]
        }
    }
}
```

이제 `@derive(Getters) type Point is { x: Float, y: Float };`를 작성하면
`.x()`와 `.y()` 메서드를 자동으로 얻을 수 있습니다.

### derive 테스트하기 {#testing-a-derive}

```verum
@cfg(test)
module tests {
    @derive(DisplayAll)
    type Pair is { a: Int, b: Int };

    @test
    fn renders_pair() {
        let p = Pair { a: 1, b: 2 };
        assert_eq(f"{p}", "Pair {a: 1, b: 2}");
    }
}
```

### derive 작성 모범 사례 {#best-practices-for-derives}

- **최소한의 기능 집합을 사용하십시오**. 대부분의 derive는
  `[TypeInfo, AstAccess]`만 필요하며, 경고나 오류가 필요할 때 `CompileDiag`를,
  호출 간 캐싱이 필요할 때 `MacroState`를 추가합니다.
- **잘못된 사용에 대해 명확한 진단을 내보내십시오**. 조용히 잘못된 코드를
  생성하는 derive는 나중에 디버깅으로 한 시간을 허비하게 만듭니다.
- **Verum 소스를 문자열로 이어 붙이지 말고 `quote`를 사용하십시오**.
  `quote` 시스템은 위생성(hygiene)을 처리하지만 문자열은 그렇지 못합니다.
- **`quote` 안에서 문자열 보간(`f"..."`)보다 `lift(value)`를 선호하십시오**.
  더 깔끔하고 `MetaSpan` 출처 정보도 올바르게 보존됩니다.

### 관련 문서 {#see-also}

- **[언어 → 메타프로그래밍](/ko/docs/language/meta/overview)**
- **[meta](/ko/docs/stdlib/meta)** — 컨텍스트, 리플렉션, `MetaSpan`, `TokenStream`.
