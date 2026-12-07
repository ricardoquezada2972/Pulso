# Pulso

Shooter arcade de vista cenital: sobrevive a oleadas de enemigos cada vez más rápidas.
Hecho con HTML5 Canvas y JavaScript puro, sin dependencias ni paso de compilación.

## Cómo jugar

Abre `index.html` en el navegador. También funciona tal cual en GitHub Pages.

| Acción | Teclado y mouse | Celular |
|---|---|---|
| Mover | WASD o flechas | Arrastra el dedo |
| Apuntar y disparar | Mouse (mantén el clic) | Automático al enemigo más cercano |
| Impulso | Barra espaciadora | Botón ⚡ |
| Pausa | P o Esc | — |

El **impulso** te hace invulnerable por un instante, destruye a los enemigos que tocas y da puntaje doble.
Tiene una recarga de 3 segundos (la barra inferior se pone amarilla cuando está listo).

## Enemigos

- **Rojo (perseguidor):** te sigue en línea recta.
- **Amarillo (veloz):** rápido, avanza en zigzag. Aparece desde la oleada 2.
- **Morado (tanque):** aguanta 6 disparos y al morir se divide en 3 veloces. Aparece desde la oleada 3.

A veces cae un ♥ que da una vida extra (máximo 5). El récord se guarda en el navegador.

## Estructura

- `index.html`: página, HUD y pantallas de menú, pausa y fin del juego
- `style.css`: estilos
- `game.js`: toda la lógica del juego (los valores ajustables están en `CFG` y `ENEMY_TYPES`, al inicio)

## Publicarlo en GitHub Pages

En el repositorio: **Settings → Pages → Build and deployment**, elige *Deploy from a branch*,
la rama `main` y la carpeta `/ (root)`. Después de unos minutos el juego queda en
`https://<tu-usuario>.github.io/<nombre-del-repo>/`.
