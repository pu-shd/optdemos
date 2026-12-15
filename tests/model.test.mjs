import { test } from "node:test";
import assert from "node:assert/strict";
import { demos, lights, balance } from "../src/models.ts";
import sources from "../src/sources.json" with { type: "json" };
import { parseTimings } from "../scripts/timings.mjs";
test("Every reviewed source has exactly one model", () => {
	assert.deepEqual(demos.map((d) => d.repo).sort(), Object.keys(sources).sort());
	assert.equal(demos.length, 18);
	for (const { sha } of Object.values(sources)) assert.match(sha, /^[0-9a-f]{40}$/);
});
for (const d of demos)
	test(`${d.repo} has finite, aligned curves at control boundaries`, () => {
		const [[, lo, hi, a], [, min, max, b]] = d.controls;
		for (const x of [lo, a, hi])
			for (const y of [min, b, max]) {
				const { series, metrics, insight } = d.run(x, y);
				assert.doesNotMatch(JSON.stringify({ metrics, insight }), /NaN|null|Infinity|undefined/);
				for (const [, v] of series) {
					assert.ok(v.length >= 2);
					assert.equal(v.length, series[0][1].length);
					assert.ok(v.every((n) => Number.isFinite(n) && n >= 0));
				}
			}
	});
test("Moderate steps converge without negative dimmers while long steps overshoot", () => {
	assert.ok(lights(24, 0.8).at(-1).loss < 0.001);
	assert.ok(lights(24, 1.4).at(-1).loss > 1);
	assert.ok(lights(24, 1.4).every((s) => s.a >= 0 && s.b >= 0));
});
test("Allowing error saves projections on the demonstration system", () => {
	assert.ok(balance(0.28, 10).work < balance(0, 10).work);
	assert.ok(balance(0.28, 24).gaps.at(-1) < 0.001);
});
test("Reject new upstream columns before interpreting measurements", () => {
	assert.throws(() => parseTimings("exp,value\nx,22"));
});
test("The two proof regions agree with the original score even on their boundary", () => {
	for (let x = -10; x <= 10; x++)
		for (let y = -10; y <= 10; y++) {
			const [[, a], [, b], [, c]] = demos.at(-1).run(x, y).metrics;
			assert.equal(a + b, c);
		}
});

import { compare } from "../scripts/upstream.mjs";
test("Inventory drift catches additions, removals and new heads without executing upstream code", () => {
	const sha = "a".repeat(40);
	const repo = (name) => ({ name, defaultBranchRef: { target: { oid: sha } } });
	assert.deepEqual(compare([repo("same")], { same: { sha } }), []);
	assert.equal(
		compare([repo("same"), repo("new")], { same: { sha: "b".repeat(40) }, gone: { sha } }).length,
		3,
	);
});
test("Every stated pass rate is achievable by a whole number of tests", () => {
	// Fractional successes make empirical bounds misleading on small batches.
	const d = demos.find((item) => item.repo === "data_driven_optimizer_guarantees");
	const [[, min, max]] = d.controls;
	for (let i = min; i <= max; i++) assert.equal((d.run(i, 91).metrics[0][1] * 91) % 100, 0);
});

test("Measured microseconds scale to total seconds without confusing thousands of runs with individual calls", () => {
	const demo = demos.find((d) => d.repo === "fomtools_experiments");
	const times = demo.run(2, 10).series[0][1];
	assert.ok(Math.abs(times[0] - 14.63061897084117) < 1e-9);
	assert.ok(Math.abs(times[2] - 0.08809) < 1e-9);
});
