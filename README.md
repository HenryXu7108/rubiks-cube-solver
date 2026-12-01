# Rubik's Cube solver

A two-phase (Kociemba) solver for the 3x3x3, written from the published
algorithm. One program, no dependencies, no installs: Node 22 runs
`node main.ts`. It reads the set from `MAKEFUN_INPUT_DIR` (one `cube.txt`
per instance, a 54-letter facelet string) and writes one `solution.txt`
per instance into `MAKEFUN_OUTPUT_DIR`, a move string in the half-turn
metric (U, U2, U' each count one move).

## How it works

Phase 1 reaches the subgroup H = <U, D, R2, F2, L2, B2> (every corner and
edge oriented, the four middle-slice edges in the slice), by iterative
deepening with pruning tables (slice+twist, slice+flip). Phase 2 solves
inside H with H's moves only, again by iterative deepening with pruning
tables (slice+corner permutation+parity, slice+edge permutation+parity).
The search keeps the shortest solution it finds within a fixed node budget
and stops early at 14 moves (par is the scramble's length less two, the
scrambles are 16 to 18 moves, so 14 is at or under par for every cube).

The search is deterministic: it counts nodes, never the clock, so two runs
write the same bytes. The whole set of 10 cubes takes about 15 seconds on
one CPU, inside the 60-second budget.

## Score

On the published practice set it scores 662,198 out of 1,000,000, against
the house two-phase baseline's 564,967. Solutions are 16 to 21 moves;
par is 14 to 16.

## License

MIT.
