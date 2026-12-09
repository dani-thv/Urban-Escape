<div align="center">

<img src="docs/escape-lnx-portada.png" alt="Escape LNX" width="681" />

### *Corre por una ciudad en ruinas. Esquiva lo imposible. No mires atrás.*

![Estado](https://img.shields.io/badge/Estado-Jugable-823c38?style=for-the-badge)
![Plataforma](https://img.shields.io/badge/Plataforma-Web%20(Navegador)-1f1a1c?style=for-the-badge)
![Motor](https://img.shields.io/badge/Phaser-3.88-d89b48?style=for-the-badge)
![Estilo](https://img.shields.io/badge/Est%C3%A9tica-Pixel%20Art-684039?style=for-the-badge)
![Idioma](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-4a3b3e?style=for-the-badge)

</div>

---

## Sinopsis

**LNX** te pisa los talones. En una avenida nocturna infestada de chatarra, grietas vivientes y criaturas hostiles, cada metro recorrido es una lucha por mantener la distancia. Corre en primera persona por tres carriles, gestiona tu munición, improvisa con herramientas callejeras y sobrevive al **Homúnculo**… una y otra vez.

---

## Características principales

- 🏃 **Runner de terror en primera persona**: 3 carriles con perspectiva dinámica, saltos, deslizamientos y cambios de carril en décimas de segundo.
- 🎨 **Estética Pixel Art + Chiptune dinámico**: gráficos nítidos sin suavizado y música procedural que reacciona a la persecución, al subsuelo y al jefe.
- ♾️ **Rejugabilidad infinita (Ciclos del Homúnculo)**: tras derrotar al jefe a los 10.000 m, la carrera continúa y el Homúnculo regresa cada 10.000 m en ciclos cada vez más agresivos.
- 🃏 **Cartas de mejora y herramientas**: 13 mejoras pasivas, 4 suministros y 9 herramientas activables (hasta 5 ranuras por partida) para adaptar tu supervivencia.
- 🕳️ **Subsuelo y atajos**: cae por *El Pozo* y escapa por la escalera del túnel, o aprovecha *Atajos de Neón* para ganar ventaja sobre LNX.
- 🏆 **45 Logros y Almanaque**: descubre criaturas, obstáculos y causas de muerte para completar tu registro.
- 🎓 **Modo Tutorial**: aprende lo básico antes de lanzarte a la persecución real.

---

## Galería de capturas

<div align="center">

| Menú Principal | Carrera y obstáculos |
| :---: | :---: |
| <img src="docs/screenshots/menu-principal.png" alt="Menú Principal" width="420" /> | <img src="docs/screenshots/obstaculos.png" alt="Carrera y obstáculos" width="420" /> |
| *Pantalla de inicio y acceso a modos* | *Persecución en 3 carriles con obstáculos y HUD* |

| Logros | Cartas de mejora |
| :---: | :---: |
| <img src="docs/screenshots/logros.png" alt="Logros" width="420" /> | <img src="docs/screenshots/menu-cartas.png" alt="Menú de cartas" width="420" /> |
| *45 logros desbloqueables* | *Elige herramientas y mejoras en carrera* |

| Enemigos del camino | |
| :---: | :---: |
| <img src="docs/screenshots/enemigos.png" alt="Enemigos del camino" width="420" /> | |
| *Encuentro con criaturas hostiles* | |

</div>

---

## Cómo se juega (Controles)

Los controles son personalizables desde **Ajustes → Controles** (con 2 ranuras por acción y soporte para **Gamepad**).

| Acción | Teclado (por defecto) | Gamepad |
| :--- | :--- | :--- |
| Moverse izquierda / derecha | `A` / `D` o `←` / `→` | Stick izquierdo / D-Pad |
| Saltar | `W` / `↑` / `Espacio` | Botón `A` / D-Pad ↑ |
| Agacharse | `S` / `↓` (mantener) | Botón `B` / D-Pad ↓ |
| Disparar | `J` / `Clic izquierdo` | — |
| Recargar | `R` | — |
| Herramientas (ranuras 1–5) | `1` `2` `3` `4` `5` | — |
| Ver estadísticas de partida | `Tab` | — |
| Pausa | `Esc` / `P` | Botón `Start` |

---

## Herramientas y amenazas destacadas

- **Armas**: *Pistola de Servicio* (con **5 %** de probabilidad de aparecer en versión **dorada**), *SMG Aguamarina* y *Escopeta Recortada*.
- **Herramientas**: *Sandevistan*, *Máscara del pozo*, *Inyección alienígena*, *Uña arrancada del barro*, *Clavija*, *Pulmón de repuesto*, *Martillo de demolición*, *Trampolín verde* y *Granada de demolición*.
- **Amenazas del camino**: *El Boxeador Sin Rostro*, *Madre Crisálida*, *Cenizo*, *Cuervo de Sutura*, **LNX** y el jefe **Sujeto Cero: El Homúnculo**. *(El Almanaque guarda todos sus detalles y secretos).*

---

## Requisitos del sistema

| | Mínimos | Recomendados |
| :--- | :--- | :--- |
| **Navegador** | Chrome, Edge o Firefox actualizado (WebGL / Canvas + Web Audio) | Última versión de Chrome / Edge / Firefox |
| **Procesador** | Dual-core 2.0 GHz | Quad-core 2.5 GHz+ |
| **Memoria RAM** | 4 GB | 8 GB |
| **Entrada** | Teclado (ratón opcional) | Teclado + ratón o Gamepad |

---

## Instalación y ejecución

```bash
# 1. Clonar el repositorio
git clone https://github.com/dani-thv/Urban-Escape.git
cd Urban-Escape

# 2. Instalar dependencias
npm install

# 3. Iniciar servidor de desarrollo
npm run dev
```

También puedes generar la versión de producción con `npm run build` y previsualizarla con `npm run preview` (o usar los scripts `iniciar-urban-escape.bat` / `iniciar-urban-escape.ps1` en Windows).

---

## Documentación

- 📘 **[Manual de Usuario en PDF](docs/Manual_Escape_LNX.pdf)** — Guía completa para principiantes: controles, HUD, obstáculos, armas, subsuelo, cartas, jefe y consejos.

---

## Créditos y licencia

Desarrollado por **Didier Andre Vesga Fuentes**, **Carla Daniela Martinez Panqueva** y **Emanuel Jared Velandia Narvaez** con **Phaser 3** y **Vite**.  
Proyecto privado / uso educativo y personal (`package.json`: `"private": true`).
