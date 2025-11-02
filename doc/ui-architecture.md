# UI Architecture & Component Library Options

## Component Library Options (MIT/Apache 2.0)

### Option 1: Preact (Recommended for Lightweight) ?

**License**: MIT ?  
**Size**: ~4KB min+gzip  
**Package**: `preact`, `preact/hooks`

### Features:
- React-like API (hooks, components)
- Extremely lightweight
- Fast virtual DOM
- TypeScript support

### Pros:
- Smallest React alternative
- Component-based architecture
- MIT License ?
- Easy to learn if familiar with React

### Cons:
- Adds ~4KB to bundle
- Requires build step

---

### Option 2: Shoelace (Web Components)

**License**: MIT ?  
**Size**: Individual components (~5-10KB each)  
**Package**: `@shoelace-style/shoelace`

### Features:
- Web Components based
- Beautiful pre-built components
- No framework required
- Tree-shakeable

### Pros:
- MIT License ?
- Beautiful UI components
- Framework agnostic
- Can use individual components

### Cons:
- Bundle size depends on components used
- Web Components polyfill for older browsers

---

### Option 3: Lit (Web Components Framework)

**License**: BSD-3-Clause ?  
**Size**: ~6KB min+gzip  
**Package**: `lit`

### Features:
- Modern Web Components
- Reactive properties
- TypeScript first
- Small and fast

### Pros:
- BSD-3-Clause License ?
- Modern standard
- TypeScript support
- Small bundle

### Cons:
- Web Components learning curve
- Newer technology

---

### Option 4: Custom Component Pattern (No Package)

**License**: N/A (our code)  
**Size**: 0KB  

### Features:
- Vanilla TypeScript components
- Custom architecture pattern
- No external dependencies

### Pros:
- Zero dependencies
- Full control
- No bundle overhead

### Cons:
- Need to build everything
- More code to maintain

---

## Architecture Pattern Options

### Option 1: Component-Based Architecture

```
src/
??? components/
?   ??? Button/
?   ?   ??? Button.ts
?   ?   ??? Button.css
?   ?   ??? Button.types.ts
?   ??? VideoPlayer/
?   ??? LibraryItem/
??? services/
?   ??? recorder.ts
?   ??? storage.ts
??? app.ts
```

### Option 2: MVC Pattern

```
src/
??? models/
??? views/
??? controllers/
??? services/
```

### Option 3: Feature-Based Architecture

```
src/
??? features/
?   ??? recording/
?   ?   ??? components/
?   ?   ??? services/
?   ?   ??? types.ts
?   ??? library/
?   ??? editing/
??? shared/
```

---

## Recommendation

**Preact + Component-Based Architecture** would be ideal:
1. MIT License ?
2. Lightweight (~4KB)
3. Component-based (clean code)
4. TypeScript friendly
5. Easy to refactor existing code
