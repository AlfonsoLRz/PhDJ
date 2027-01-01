// node --experimental-strip-types --test tests/grid.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"
import { fit, move, overlaps, resize, validate, type Layout } from "../frontend/src/board/grid.ts"

const grid = { cols: 12, rows: 8 }
const min = (k: string) => (k === "a" ? { w: 3, h: 2 } : { w: 2, h: 1 })
const base: Layout = { a: { x: 0, y: 0, w: 7, h: 3 }, b: { x: 7, y: 0, w: 5, h: 6 }, c: { x: 0, y: 3, w: 4, h: 3 }, d: { x: 4, y: 3, w: 3, h: 3 } }

test("moves into free space", () => {
  assert.deepEqual(move(base, "d", { x: 5, y: 6 }, { x: 6, y: 7 }, grid, min)!.d, { x: 4, y: 5, w: 3, h: 3 }, "keeps its size nearby")
  assert.deepEqual(move(base, "d", { x: 9, y: 6 }, { x: 10, y: 7 }, grid, min)!.d, { x: 9, y: 6, w: 3, h: 2 }, "shrinks to the gap")
  const roomy = { a: base.a, c: base.c }
  assert.deepEqual(move(roomy, "c", { x: 20, y: 20 }, { x: 11, y: 7 }, grid, min)!.c, { x: 8, y: 5, w: 4, h: 3 }, "stays on the board")
})
test("swaps with the widget under the finger", () => {
  const next = move(base, "a", { x: 7, y: 1 }, { x: 9, y: 2 }, grid, min)!
  assert.deepEqual([next.a, next.b], [base.b, base.a])
})
test("refuses a swap below the minimum size", () => {
  const tight: Layout = { a: { x: 0, y: 0, w: 3, h: 2 }, b: { x: 3, y: 0, w: 2, h: 1 } }
  assert.equal(move(tight, "a", { x: 2, y: 0 }, { x: 3, y: 0 }, grid, min), null)
})
test("resizing pushes, then shrinks, then stops", () => {
  const row: Layout = { a: { x: 0, y: 0, w: 4, h: 2 }, b: { x: 4, y: 0, w: 4, h: 2 } }
  const right = (n: number) => resize(row, "a", { right: true }, n, 0, grid, min)
  assert.deepEqual(right(4).b, { x: 8, y: 0, w: 4, h: 2 })
  assert.deepEqual(right(6), { a: { x: 0, y: 0, w: 10, h: 2 }, b: { x: 10, y: 0, w: 2, h: 2 } })
  assert.deepEqual(right(12), right(6))
  assert.deepEqual(resize(row, "a", { right: true }, -9, 0, grid, min).a.w, 3)
  assert.deepEqual(resize(row, "b", { left: true }, 1, 0, grid, min).b, { x: 5, y: 0, w: 3, h: 2 })
})
test("fit finds the tapped gap or nothing", () => {
  assert.deepEqual(fit(base, grid, { w: 4, h: 2 }, { w: 2, h: 1 }, { x: 11, y: 7 }), { x: 8, y: 6, w: 4, h: 2 })
  assert.equal(fit({ a: { x: 0, y: 0, w: 12, h: 8 } }, grid, { w: 4, h: 2 }, { w: 2, h: 1 }), null)
})
test("validate rejects damaged layouts and drops unknown widgets", () => {
  const known = ["a", "b", "c", "d"]
  assert.deepEqual(validate(base, known, grid, min), base)
  assert.deepEqual(validate({ ...base, gone: {} }, known, grid, min), base)
  assert.deepEqual(validate({}, known, grid, min), {})
  for (const bad of [null, [], "x", { a: null }, { a: { x: 0.5, y: 0, w: 4, h: 2 } }, { a: { x: 11, y: 0, w: 4, h: 2 } }, { a: base.a, b: base.a }])
    assert.equal(validate(bad, known, grid, min), null)
})
test("random gestures never break the board", () => {
  let seed = 7
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  let layout = base
  let changed = 0
  for (let i = 0; i < 4000; i++) {
    const key = "abcd"[rnd(4)]
    const next = rnd(2)
      ? move(layout, key, { x: rnd(16) - 2, y: rnd(12) - 2 }, { x: rnd(12), y: rnd(8) }, grid, min)
      : resize(layout, key, { left: !rnd(2), right: !rnd(2), top: !rnd(2), bottom: !rnd(2) }, rnd(9) - 4, rnd(9) - 4, grid, min)
    if (!next) continue
    if (next !== layout) changed++
    layout = next
    assert(validate(layout, ["a", "b", "c", "d"], grid, min), JSON.stringify(layout))
    assert.equal(Object.keys(layout).length, 4)
    const all = Object.values(layout)
    assert(all.every((r, n) => all.every((o, m) => n === m || !overlaps(r, o))))
  }
  assert(changed > 1500)
})
