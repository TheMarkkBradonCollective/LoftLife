# routing

One shared stop queue per car, plus bank dispatch.

## What it owns

- `addCarCall()` — a destination pressed inside;
- `addHallCall()` — a direction pressed on a landing;
- `pickNextFloor()` — directional collective control;
- `serviceOrder()` — the order the car will stop at;
- `assignHallCall()` — which car of a bank answers a landing call;
- `clearCallsAt()` — an answered landing.

## Rules

- The car keeps its direction while a request is ahead of it, serves the nearest
  one, and reverses only when nothing remains in front.
- Car calls and hall calls share one queue, so every passenger sees the same stop
  order.
- A landing call is answered by exactly one car. A car already at the landing
  wins, then an idle car, then a car already travelling towards the call. A full
  car never takes a new call.
- The queue is data on the car, not a timer on a client. Two clients cannot hold
  different queues.

## Limit

Dispatch is nearest-car with direction preference, not a traffic-predicted
group controller. That is enough for six banks of one or two cars and keeps the
behaviour explainable and testable.
