import { test } from "node:test";
import assert from "node:assert/strict";
import { demos, estimateSources, balance } from "../src/models.ts";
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
test("Moderate steps converge without negative emissions while long steps overshoot", () => {
	assert.ok(estimateSources(24, 0.8).at(-1).loss < 0.001);
	assert.ok(estimateSources(24, 1.4).at(-1).loss > 1);
	assert.ok(estimateSources(24, 1.4).every((s) => s.a >= 0 && s.b >= 0));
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

test("Network benchmark quotes the median of per-run speedups", () => {
	// The ratio of the separate median timings is 166.1, which is a different statistic.
	const result = demos.find((d) => d.repo === "fomtools_experiments").run(2, 10);
	assert.equal(result.metrics[2][1], "162.0×");
	assert.match(result.insight, /139.6×.*219.4×/);
});

test("Suggested comparisons stay inside the controls and vary only one assumption", () => {
	// Changing both assumptions at once confounds interpretation of the comparison.
	for (const demo of demos) {
		const [, a, b] = demo.compare;
		const defaults = demo.controls.map((c) => c[3]);
		assert.equal([a, b].filter((v, i) => v !== defaults[i]).length, 1, demo.repo);
		assert.ok([a, b].every((v, i) => v >= demo.controls[i][1] && v <= demo.controls[i][2]));
		assert.notDeepEqual(demo.run(a, b).metrics, demo.run(...defaults).metrics);
	}
});
test("The clinic setting with lower mean travel can have a longer maximum trip", () => {
	const d = demos.find((d) => d.repo === "mro_experiments");
	assert.match(d.run(3, 9).insight, /26.4 km.*37 km.*25.2 km.*46 km/);
});
test("Demand compression preserves the mean but can obscure the peak", () => {
	const { series, metrics } = demos.find((d) => d.repo === "online_mro").run(65, 1);
	const total = (v) => v.reduce((a, b) => a + b, 0);
	assert.ok(Math.abs(total(series[0][1]) - total(series[1][1])) < 1e-9);
	assert.equal(metrics[1][1], 9);
});
test("Energy decomposition proves the same law in both regions", () => {
	// Both corrections must remain nonnegative when velocities cross zero.
	const d = demos.find((d) => d.repo === "DisjunctiveSOS.jl");
	for (let x = -10; x <= 10; x++)
		for (let y = -10; y <= 10; y++) {
			const [[, square], [, correction], [, loss]] = d.run(x, y).metrics;
			assert.equal(loss, x * x + x * y + y * y);
			assert.ok(square >= 0 && correction >= 0);
		}
});
test("The selected stage can pass while the worst case still exceeds 50 nm", () => {
	const d = demos.find((d) => d.repo === "sdp_algo_verify");
	const [worst, sample] = d.run(25, 5).series;
	assert.ok(worst[1].at(-1) > 50 && sample[1].at(-1) < 50);
	assert.ok(d.run(25, 8).series[0][1].at(-1) < 50);
});
