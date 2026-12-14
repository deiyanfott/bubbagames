# 0001 Phaser 4, TypeScript and Vite

Status: accepted (2026-12-13)

## Decision

The game is written in TypeScript with Phaser 4 (Arcade physics) and built with Vite into static
files. No backend.

## Options considered

| Option                       | For                                                                                       | Against                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Phaser + TypeScript (chosen) | Mature 2D engine, arcade physics, scenes, input and scaling built in, runs in any browser | Large library (about 408 KB gzip)                                |
| Plain canvas + TypeScript    | Smallest download                                                                         | Physics, input, scenes and scaling by hand                       |
| Godot (web export)           | Full editor                                                                               | Heavier web build, separate toolchain, harder for agents to edit |
| Unity (WebGL)                | Industry standard                                                                         | Large download, licence terms, slow builds                       |

## Consequences

Scenes, sprites and art need a real browser, so they are tested with Playwright journeys. Game
rules and data are kept in plain modules that unit tests can load in Node.
