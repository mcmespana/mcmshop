# CLAUDE.md — Tienda MCM

Nuxt 4 (Vue 3) y Tailwind 4 sobre la API de Holded. Stack, estructura y variables de entorno en
[`README.md`](README.md); cómo se comporta Holded de verdad, en [`HALLAZGOS.md`](HALLAZGOS.md).

**Antes de tocar nada visual, lee [`design.md`](design.md).**

## Skills de diseño y animación

De Emil Kowalski (<https://aiforui.dev/skills>), en `.agents/skills/` (`.claude/skills/` son
enlaces). Actualizar: `npx skills@latest update -p --prune`.

**`design.md` manda sobre cualquier skill** (duraciones, curvas, componentes, anti-defaults).

Las curvas que traen las skills (`--ease-out`, `--ease-in-out`, `--ease-drawer`) son las de
`design.md` §3.4 con otro nombre: usa `--ease-brio`, `--ease-vaiven` y `--ease-cajon`, y si el
CSS aún no las tiene, defínelas con esos nombres.

Los ejemplos de las skills son de React: aquí tradúcelos a Vue (`<Transition>` o CSS) y no instales
librerías de React. Las celebraciones permitidas son solo las de `design.md` §7; en `/tpv`, nada.

### Úsalas sin preguntar

Di en una línea cuál vas a usar y por qué.

| Cuando… | Skill |
|---|---|
| vas a crear o cambiar una animación, transición o efecto al pulsar | `emil-design-eng`, **antes** de escribirlo |
| algo se arrastra o se desliza con el dedo, como una hoja que se cierra tirando | `gestures` |
| varias cosas se animan a la vez (lista escalonada, cambio de vista) | `choreograph` |
| vas a dar por terminado un cambio que toca animaciones | `improve-animations review`, solo sobre el diff. Con *Block*, arregla antes de entregar |
| una animación va a tirones, sobra o se rompe al pulsar rápido | `improve-animations` (`performance`, `remove` o `interrupt`) |
| algo salta al cargar o al actualizarse | `fix-layout-shift`, solo en ese punto |
| va bien en el ordenador y mal en el móvil | `mobile-native` |
| te describo un efecto que no sé nombrar | `animation-vocabulary` |
| pido algo **nuevo y grande**: una pantalla o un flujo sin patrón en esta app, en `design.md` §4 ni en las otras apps MCM | `ui-research`, **antes** de diseñar |

Un `hover` que solo cambia de color no cuenta como animación: no dispara `emil-design-eng` ni la revisión.
Si lo nuevo y grande no es de interfaz, investiga igual (documentación oficial y cómo está ya
resuelto en el repo) y cuéntamelo antes de construir.

### Pregunta antes

Una sola pregunta, diciendo qué harías y cuánto abarca:

- pasadas sobre varias pantallas o toda la app (`improve-animations audit` o `find`, o cualquier
  otra skill aplicada a todo);
- `break-ui` al terminar una pantalla nueva que pinta datos reales (nombres, importes, listas);
- `ui-research` para un módulo nuevo entero hecho con patrones conocidos, o si no está claro que lo
  nuevo sea tan grande;
- cualquiera que vaya a instalar dependencias o a dejar código de prueba en el repo.

Si ya lo he pedido con ese alcance, no vuelvas a preguntar.

### Solo si yo las pido

Su autor las bloquea para que no se disparen solas. Si encajan, sugiérelas en una línea; si te
digo que sí, lee su `SKILL.md` y síguelo.

- `/prototype`: no me decido y quiero ver varias versiones.
- `/learn-taste`: al final de una sesión en la que te he corregido. Escribe en `design.md`, en
  minúsculas: no crees otro `DESIGN.md`. Si la regla va en §1–6, se cambia en los cuatro repos.
- `/find-me-a-prompt`: tengo tiempo y quiero ver qué merece la pena mejorar.
- `/ask-emil`: no sé cuál toca.

Los `/dsb-*` (repasos en masa), igual: solo si los pido.

### No uses ninguna

Para textos, bugs de lógica, datos, SQL, API o cambiar un color por su token. No las encadenes
por sistema ni repitas la misma revisión sobre el mismo diff.
