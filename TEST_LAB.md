# Laboratorio de Pruebas (`PRUEBAS` / `TestLabScene`)

El botón **`PRUEBAS`** está oculto temporalmente en el menú principal para compilar la beta pública del juego, pero **toda su funcionalidad sigue intacta** en el código.

## Cómo volver a mostrar el botón `PRUEBAS`

En [`src/scenes/MenuScene.ts`](src/scenes/MenuScene.ts), cambia la constante `SHOW_TEST_LAB` a `true`:

```ts
const SHOW_TEST_LAB = true;
```

Con ese único cambio volverá a aparecer el botón **`PRUEBAS`** al final del menú principal.

## Archivos involucrados

- [`src/scenes/MenuScene.ts`](src/scenes/MenuScene.ts) — Flag `SHOW_TEST_LAB` y entrada del botón `PRUEBAS`.
- [`src/scenes/TestLabScene.ts`](src/scenes/TestLabScene.ts) — Escena completa del laboratorio (armas, obstáculos, enemigos, herramientas, bossfight, animaciones de muerte, desbloqueo y lanzamiento de Modo Pesadilla).
- [`src/core/SceneKeys.ts`](src/core/SceneKeys.ts) — Clave `SCENES.TEST_LAB` (marcada con `// TEMP: PRUEBAS`).

## Cómo eliminarlo por completo (para release final)

1. Borrar `src/scenes/TestLabScene.ts` y este archivo `TEST_LAB.md`.
2. Quitar las líneas marcadas con `// TEMP: PRUEBAS` en `src/scenes/MenuScene.ts` y `src/core/SceneKeys.ts`.
3. Verificar con `npm run typecheck`, `npm run lint` y `npm run build`.
