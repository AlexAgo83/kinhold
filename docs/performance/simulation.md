# Simulation performance

**Go for the 1,000-agent prototype.** The measured p95 is 1.10 ms per tick
with up to 623 agents in detailed simulation. Keep 2 ms p95 as a provisional
compute target for this workload on comparable hardware. The highest observed
tick took 8.90 ms, so the p95 target leaves room for routine ticks while
occasional spikes still need headroom.

## Workload

Run `npm run bench:sim` or `npm run bench:sim -- <label>` on Node 22.
The command runs seed 42 for 10,000 ticks with 1,000 agents on a 64 by 64
cell map. Each region is 8 by 8 cells with seeded terrain costs from 1 to 4.
One tick advances ten in-game seconds. Every 100 ticks, the players move and
the number of bubbles cycles from one to four. Each bubble has a Manhattan
radius of 12 cells.

Agents inside any bubble follow a region graph route with terrain-weighted
A* between region gates. Agents outside all bubbles take coarse regional steps
and sample representative cells along their route. Moving between modes
preserves the destination. The five factions harvest and consume food every
three in-game hours, then raid, trade, or settle according to their reserves.

The run took place on a shared x86-64 Linux worker with Node 22.22.3.
[The JSON Lines history](../../perf/sim.jsonl) records the base commit, working
tree state, run label, and measurements. The table uses the `baseline` run on
the implementation working tree.

## Measurements

| Metric | Baseline |
| --- | ---: |
| Tick compute time, median | 0.297 ms |
| Tick compute time, p95 | 1.098 ms |
| Tick compute time, max | 8.900 ms |
| Slowest detailed route calculation | 1.619 ms |
| Detailed routes calculated | 158,448 |
| Agents immobile for more than 60 in-game seconds | 0 |
| Longest consecutive immobility | 40 in-game seconds |
| One bubble JSON snapshot, median | 5,384.5 bytes |
| One bubble JSON snapshot, p95 | 8,765 bytes |
| One bubble JSON snapshot, max | 10,426 bytes |
| Peak detailed agent count | 623 |
| Promotions / demotions | 140,454 / 140,173 |
| Journeys completed | 291,672 |
| Cumulative faction food shortfall | 0 |

Tick timing includes bubble moves and route computation. After each tick,
the benchmark rotates through the active bubbles, serializes one full bubble
as UTF-8 JSON, and measures its byte length separately. A snapshot contains
its version, tick, center, and each visible agent's ID, faction, and cell.
The immobility metric tracks the longest consecutive run of ticks each agent
spent in the same cell while travelling, including normal movement delays.
An initial run found 154 agents that waited up to 70 seconds when a terrain
delay and a coarse movement delay overlapped. The final implementation bounds
the coarse movement interval across demotion and covers that case in CI.

## Transport recommendation

Start with plain `ws`. A full snapshot at the measured p95 would carry
about 86 KiB/s of JSON payload per client at an illustrative 10 updates per
real-time second. That is a starting point for the custom loop and leaves
delta updates as an option if payloads grow. Revisit Colyseus if room
management or reconnection becomes a substantial part of the server work.

The recommendation uses one seeded workload with walkable terrain and a small
snapshot schema. Measure again with obstacles, larger entity payloads, and
actual transport framing and serialization before setting a production tick
or bandwidth budget.
