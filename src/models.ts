import timings from "./timings.json" with { type: "json" };
import type sources from "./sources.json";
export type Repo = keyof typeof sources;
type Control = [
	label: string,
	min: number,
	max: number,
	start: number,
	unit?: string,
	options?: string[],
];
type Result = {
	metrics: [string, string | number][];
	insight: string;
	axis: string;
	series: [string, number[]][];
	bars?: string[];
	xStart?: number;
};
export type Demo = {
	repo: Repo;
	group: "Speed" | "Planning" | "Reliability" | "Learning";
	title: string;
	summary: string;
	setup: string;
	method: string;
	controls: Control[];
	run: (a: number, b: number) => Result;
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const avg = (a: number[]) => sum(a) / a.length;
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const best = (a: number[]) => a.indexOf(Math.min(...a));
const last = <T>(a: T[]) => a[a.length - 1];

// A pair of light sources, each spilling 1/4 of its output into the other region.
export function lights(n: number, step: number) {
	let a = 0,
		b = 0;
	return range(n + 1).map((i) => {
		const left = a + 0.25 * b,
			right = b + 0.25 * a;
		const loss = Math.hypot(left - 90, right - 30);
		if (i < n) {
			a = Math.max(0, a - step * (left - 90 + 0.25 * (right - 30)));
			b = Math.max(0, b - step * (right - 30 + 0.25 * (left - 90)));
		}
		return { a, b, loss };
	});
}

// Unit metric and relaxation. For diagonal A, a random row projection solves
// exactly one coordinate of (I + AAᵀ)ν = λ - b + Ax.
export function balance(sigma: number, n: number) {
	let seed = 23;
	const rows = [0.65, 0.9, 1, 1.15, 1.25, 1.4].map((a, i) => ({ a, b: i + 1, x: 0, l: 0, v: 0 }));
	let work = 0;
	const gaps = range(n).map(() => {
		const assess = () =>
			rows.map(({ a, b, x, l, v }) => {
				const xi = x - a * v,
					candidate = (xi - a * v) / 2;
				return {
					error: v - a * xi - l + b,
					dx: candidate - xi,
					dl: a * xi - b,
					gap: a * candidate - b,
				};
			});
		let state = assess();
		while (
			Math.hypot(...state.map((s) => s.error)) >
			Math.max(1e-12, sigma * Math.hypot(...state.flatMap((s) => [s.dx, s.dl])))
		) {
			seed = (seed * 16807) % 2147483647;
			const row = rows[Math.floor((seed / 2147483647) * rows.length)];
			row.v = (row.l - row.b + row.a * row.x) / (1 + row.a ** 2);
			work++;
			state = assess();
		}
		for (const [i, s] of state.entries()) {
			rows[i].x += s.dx;
			rows[i].l += s.dl;
		}
		return Math.hypot(...state.map((s) => s.gap));
	});
	return { gaps, work };
}

const days = [32, 38, 43, 44, 49, 56, 59, 61, 62, 63, 66, 71, 76, 81, 90, 94];
const names = [
	"Signal cleanup · FISTA",
	"Signal cleanup · ISTA",
	"Network · scaled",
	"Network · scaled + momentum",
	"Network · plain",
	"Network · momentum",
	"Control · R12",
	"Control · R6",
];
export const demos: Demo[] = [
	{
		repo: "fomtools",
		group: "Speed",
		title: "Find the perfect mix",
		summary: "Tune two overlapping spotlights to hit a target brightness in fewer steps.",
		setup:
			"A gallery wants 90 units of light on a painting and 30 on the wall. Each lamp also sends a quarter of its light next door. Starting in the dark, adjust both dimmers after each reading.",
		method:
			"FOMTools turns repeated mathematical steps into solvers and checks their behavior. This runs the projected gradient update from its nonnegative least squares tutorial on two lamps. A dimmer can never go below zero. The chart measures the combined distance from both targets.",
		controls: [
			["Adjustments", 1, 24, 8],
			["Step size", 5, 140, 110, "%"],
		],
		run(n, s) {
			const path = lights(n, s / 100),
				{ a, b, loss } = last(path);
			return {
				metrics: [
					["Painting", (a + b / 4).toFixed(1)],
					["Wall", (b + a / 4).toFixed(1)],
					["Error", loss.toFixed(2)],
				],
				insight:
					s >= 128
						? "The adjustments overshoot. Try a shorter step to settle both lights."
						: `Set the lamps to ${a.toFixed(1)} and ${b.toFixed(1)}. The combined error has fallen by ${pct(1 - loss / path[0].loss)}. Try 140% to see how jumping too far can backfire.`,
				axis: "Adjustments",
				series: [
					["Your error", path.map((p) => p.loss)],
					["Small steps (20%)", lights(n, 0.2).map((p) => p.loss)],
				],
			};
		},
	},
	{
		repo: "rand_nla_fom",
		group: "Speed",
		title: "Know when to move on",
		summary: "See how skipping small corrections can save work in a larger calculation.",
		setup:
			"Six pumps must fill six tanks at different rates. Each round, a controller randomly checks individual pump settings until the remaining mismatch is small enough to advance. How much checking is worth it?",
		method:
			"A small Douglas–Rachford solver minimizes squared effort with six independent flow requirements. It uses the repository’s relative error test and randomized row projections on a diagonal system. The same random sequence starts each run. Checks count row updates, not elapsed time.",
		controls: [
			["Error tolerance", 0, 45, 28, "%"],
			["Rounds", 2, 24, 10],
		],
		run(s, n) {
			const a = balance(s / 100, n),
				b = balance(0, n);
			return {
				metrics: [
					["Your checks", a.work],
					["Strict checks", b.work],
					["Final mismatch", last(a.gaps).toFixed(4)],
				],
				insight: `This run used ${a.work} checks versus ${b.work} for a strict solve. The strict run ended with ${last(b.gaps).toFixed(4)} mismatch. Compare both costs before choosing a tolerance.`,
				axis: "Rounds",
				xStart: 1,
				series: [
					["Your mismatch", a.gaps],
					["Strict mismatch", b.gaps],
				],
			};
		},
	},
	{
		repo: "fomtools_experiments",
		group: "Speed",
		title: "Race the same calculation",
		summary: "Compare three ways to run the same instructions using real lab timings.",
		setup:
			"A controller may need to make the same kind of decision thousands of times. Pick a task and scale up the number of runs to see how tiny time differences add up.",
		method:
			"Speedup divides the displayed runs’ unrounded original time by tuned time. This ratio can differ from a median of individual speedups. The source reports Apple M4 Pro timings for 200 steps, with medians across three code generation runs. Each bar multiplies a measured time by your repeat count. This projection excludes setup and assumes constant speed. It does not time your device.",
		controls: [
			["Task", 0, 7, 2, "", names],
			["Runs", 1, 100, 10, "k"],
		],
		run(i, n) {
			const times = timings[i].times.map((t) => (t * n) / 1000);
			return {
				metrics: [
					["Original", `${times[0].toFixed(2)} s`],
					["Tuned", `${times[2].toFixed(3)} s`],
					["Speedup", `${(times[0] / times[2]).toFixed(1)}×`],
				],
				insight: `Translating Python array operations to C brings the estimate to ${times[1].toFixed(3)} seconds. Tuning that C code saves another ${(times[1] - times[2]).toFixed(3)} seconds.`,
				axis: "Estimated total time",
				bars: ["Python", "Generated C", "Tuned C"],
				series: [["Seconds", times]],
			};
		},
	},
	{
		repo: "dro_pep",
		group: "Reliability",
		title: "When the easy jobs run out",
		summary: "Stress-test a shortcut by sending it a harder mix of jobs.",
		setup:
			"A machine adjusts its position toward a mark. Most jobs respond gently. Others move three times as far for the same instruction. See how a setting that looks good in the workshop fares when the job mix shifts.",
		method:
			"DRO-PEP studies performance over uncertain distributions. Here two quadratic costs have curvature 1 and 3. We compute the worse average squared distance at the two endpoints of an allowed increase in hard jobs. This is a two-case stress test, without the paper’s full distribution model.",
		controls: [
			["Extra hard jobs", 0, 90, 40, "%"],
			["Step size", 20, 75, 63, "%"],
		],
		run(d, s) {
			const loss = (p: number) =>
				range(7).map(
					(i) => 100 * ((1 - p) * (1 - s / 100) ** (2 * i) + p * (1 - (3 * s) / 100) ** (2 * i)),
				);
			const base = loss(0.1),
				worst = loss(0.1 + d / 100).map((x, i) => Math.max(base[i], x));
			return {
				metrics: [
					["Usual loss", last(base).toFixed(3)],
					["Worst mix", last(worst).toFixed(3)],
				],
				insight:
					"The usual mix has 10% hard jobs. At a 50% step both job types shrink the distance by half each round, so the mix stops mattering.",
				axis: "Adjustments",
				series: [
					["Worst loss", worst],
					["Usual loss", base],
				],
			};
		},
	},
	{
		repo: "cvxro",
		group: "Planning",
		title: "Pack for a cloudy day",
		summary: "Keep a solar-powered kitchen running when the forecast misses.",
		setup:
			"Each hot meal takes one unit of power. Solar panels should supply 100 units, but clouds may cut that by up to 40. Choose how much shortfall to plan for, then put your plan through a cloudy afternoon.",
		method:
			"CVXRO represents uncertain constraints. This one-variable example maximizes meals subject to having enough power for every shortfall in your chosen range. The limiting case is the lowest supply. An actual loss outside the range can still break the promise.",
		controls: [
			["Planned shortfall", 0, 40, 20, "%"],
			["Actual loss", 0, 40, 30, "%"],
		],
		run(p, a) {
			return {
				metrics: [
					["Promised", 100 - p],
					["Served", 100 - Math.max(p, a)],
					["Unfilled", Math.max(0, a - p)],
				],
				insight:
					p >= a
						? `Every promise holds, with ${p - a} units of unused power. Planning for heavier clouds costs capacity on sunny days.`
						: `Clouds left ${a - p} people waiting. A buffer of at least ${a}% would have covered this day.`,
				axis: "Meals",
				bars: ["Sunny plan", "Your plan", "Can serve"],
				series: [["Meals possible or planned", [100, 100 - p, 100 - a]]],
			};
		},
	},
	{
		repo: "l2ws",
		group: "Learning",
		title: "Give a drone a head start",
		summary: "Use past flights to get closer to a landing pad on the first try.",
		setup:
			"A drone needs a sideways correction before touchdown. It can start from zero or predict a correction from five previous flights. Add an unexpected gust to see where experience falls short.",
		method:
			"L2WS learns starting points for iterative solvers, including quadcopter control. Here a line fitted through the origin maps reported wind to drift. Each refinement removes 40% of the remaining error. This isolates the starting guess without simulating a flight.",
		controls: [
			["Reported wind", 1, 20, 12, " km/h"],
			["Unseen gust", -10, 10, 2, " m"],
		],
		run(w, g) {
			const x = [2, 4, 6, 8, 10],
				y = [1, 2.2, 2.9, 4, 5.1];
			const guess = (w * sum(x.map((v, i) => v * y[i]))) / sum(x.map((v) => v * v)),
				target = w / 2 + g;
			const errors = (start: number) => range(11).map((i) => Math.abs(target - start) * 0.6 ** i);
			return {
				metrics: [
					["Predicted", `${guess.toFixed(1)} m`],
					["Needed", `${target.toFixed(1)} m`],
					["After 3 steps", `${errors(guess)[3].toFixed(2)} m`],
				],
				insight: `Starting from zero leaves ${errors(0)[3].toFixed(2)} m after three steps. ${errors(0)[0] < errors(guess)[0] ? "A surprise gust made the learned guess worse." : "Try a gust against the wind to challenge the prediction."}`,
				axis: "Refinements",
				series: [
					["Learned start (m)", errors(guess)],
					["Zero start (m)", errors(0)],
				],
			};
		},
	},
	{
		repo: "online_mro",
		group: "Planning",
		title: "Keep up with a data stream",
		summary: "Compress a growing stream of readings into a few moving averages.",
		setup:
			"A sensor sends a new reading every minute. Keep only a few representative values. Each incoming reading joins the closest group and updates its average.",
		method:
			"Online MRO compresses observations for decisions under uncertainty. This simplified fixed-group stream keeps counts and exact running means, as in the linked tests. It omits the multi-level merging and robust decision stage. The chart reconstructs past readings using their final group averages.",
		controls: [
			["Readings", 12, 150, 65],
			["Groups", 1, 10, 4],
		],
		run(n, k) {
			const raw = range(n).map((i) => 50 + 24 * Math.sin(i * 2.7) + 15 * Math.cos(i * 0.23));
			const centers = raw.slice(0, k),
				counts = centers.map(() => 0);
			const ids = raw.map((v) => {
				const j = best(centers.map((c) => Math.abs(c - v)));
				centers[j] += (v - centers[j]) / ++counts[j];
				return j;
			});
			const fit = ids.map((j) => centers[j]);
			return {
				metrics: [
					["Values kept", k],
					["Readings per group", (n / k).toFixed(1)],
					["Mean error", avg(raw.map((x, i) => Math.abs(x - fit[i]))).toFixed(1)],
				],
				insight:
					"Each group stores a count and a center. Weight the centers by their counts and you recover the original average of " +
					avg(raw).toFixed(2) +
					", even when individual details disappear.",
				axis: "Minute",
				xStart: 1,
				series: [
					["Reading", raw],
					["Group average", fit],
				],
			};
		},
	},
	{
		repo: "mro_experiments",
		group: "Planning",
		title: "Place a pickup station",
		summary: "Find out when grouping nearby customers changes the best location.",
		setup:
			"Customers live along a 100 km road. Try every kilometer marker and find the shortest average trip. How close can you get if you only know a few neighborhood centers?",
		method:
			"The upstream facility experiments cluster data to simplify robust decisions. Here we isolate compression by grouping sorted addresses into equal-size slices. Their weighted centers replace individual customers. The true average trip reveals what that approximation costs.",
		controls: [
			["Neighborhoods", 1, 10, 3],
			["East-side customers", 2, 20, 9],
		],
		run(k, n) {
			const homes = [4, 7, 8, 14, 16, 18, 23, 25, 26, 28, 32, 33, ...range(n).map((i) => 70 + i)];
			const groups = range(k).map((i) =>
				homes.slice(Math.floor((i * homes.length) / k), Math.floor(((i + 1) * homes.length) / k)),
			);
			const costs = (a: number[]) => range(101).map((x) => avg(a.map((h) => Math.abs(h - x))));
			const all = costs(homes),
				rough = costs(groups.flatMap((g) => g.map(() => avg(g))));
			return {
				metrics: [
					["Grouped choice", `${best(rough)} km`],
					["Exact choice", `${best(all)} km`],
					["Extra travel", `${(all[best(rough)] - Math.min(...all)).toFixed(2)} km`],
				],
				insight:
					"The lowest point on each curve gives a station location. Several sites can tie. Extra travel measures the average penalty per customer at the grouped choice.",
				axis: "Station location (km)",
				series: [
					["Actual trip (km)", all],
					["Grouped estimate", rough],
				],
			};
		},
	},
	{
		repo: "lropt_experiments",
		group: "Planning",
		title: "Bake before the rush",
		summary:
			"Learn how many loaves to bake when selling out and wasting food have different costs.",
		setup:
			"A bakery has records from 16 days. A spare loaf costs $1. Missing a sale costs more. Try different production levels, then see which buffer would have cost least on those days.",
		method:
			"The newsvendor experiment learns uncertainty sets with decision costs in mind. Our one-product analogy learns a buffer above average sales by checking every whole-loaf order from 0 to 100. It shows historical fit only.",
		controls: [
			["Lost sale cost", 1, 12, 4, " $"],
			["Loaves baked", 30, 100, 60],
		],
		run(c, n) {
			const cost = range(101).map((q) => avg(days.map((d) => (d > q ? (d - q) * c : q - d))));
			const q = best(cost);
			return {
				metrics: [
					["Your daily cost", `$${cost[n].toFixed(2)}`],
					["Best batch", q],
					["Best cost", `$${cost[q].toFixed(2)}`],
				],
				insight: `Average demand was ${avg(days).toFixed(1)} loaves. The cheapest batch was ${q}. Increase the cost of a missed sale and watch the low point shift.`,
				axis: "Loaves baked",
				series: [
					["Mean cost ($)", cost],
					["Your daily cost", cost.map(() => cost[n])],
				],
			};
		},
	},
	{
		repo: "learning_algorithm_hyperparameters",
		group: "Learning",
		title: "Learn a better stride",
		summary: "Compare a steady stride with a sequence tuned on past jobs.",
		setup:
			"A robot corrects the remaining distance to a marker. Different surfaces multiply each command by different amounts. Train a two-step pattern on three surfaces and test it on a new one.",
		method:
			"The research learns algorithm settings over time. Here we search step sizes from 0.1 to 1 in tenths for the pair with the lowest mean squared error after two updates. The comparison uses the best constant pair on the same grid.",
		controls: [
			["Test response", 5, 35, 24, " tenths"],
			["Rounds", 1, 5, 2],
		],
		run(r, n) {
			const steps = range(10).map((i) => (i + 1) / 10);
			const pairs = steps.flatMap((a) => steps.map((b) => [a, b]));
			const score = ([a, b]: number[]) =>
				avg([1, 1.5, 2].map((v) => ((1 - a * v) * (1 - b * v)) ** 2));
			const fit = (p: number[][]) => p[best(p.map(score))];
			const pair = fit(pairs),
				flat = fit(pairs.filter(([a, b]) => a === b));
			const track = (p: number[]) => {
				let v = 100;
				return range(n * 2 + 1).map((i) => {
					if (i > 0) v *= Math.abs(1 - (p[(i - 1) % 2] * r) / 10);
					return v;
				});
			};
			return {
				metrics: [
					["Learned pair", pair.join(" → ")],
					["Fixed stride", flat[0]],
					["Pair error", last(track(pair)).toFixed(2)],
				],
				insight:
					"The training responses were 1, 1.5 and 2. At a response of " +
					(r / 10).toFixed(1) +
					", the fixed stride ends with " +
					last(track(flat)).toFixed(2) +
					" units of error. Training on a narrow range can leave surprises.",
				axis: "Steps",
				series: [
					["Learned error", track(pair)],
					["Fixed error", track(flat)],
				],
			};
		},
	},
	{
		repo: "l2ws_qp",
		group: "Learning",
		title: "Anticipate a bend",
		summary: "Give a steering planner a useful first guess before a tight deadline.",
		setup:
			"A model car balances following a bend against changing direction too sharply. Give the planner just a few calculations and see whether a guess from earlier bends helps.",
		method:
			"The vehicle example uses learned starts for quadratic programs. Here the cost is squared tracking error plus half the squared steering angle, capped at 20° of steering. A linear fit to solved gentle bends gives a starting angle of two thirds of the bend. Each step closes 45% of the distance to the unconstrained optimum, then clips.",
		controls: [
			["Bend", 1, 55, 26, "°"],
			["Time budget", 1, 8, 2, " steps"],
		],
		run(b, n) {
			const ideal = Math.min(20, b / 1.5);
			const steer = (v: number) =>
				range(n + 1).map((i) => {
					if (i > 0) v = Math.min(20, v + 0.45 * (b / 1.5 - v));
					return v;
				});
			const start = steer(ideal),
				cold = steer(0);
			return {
				metrics: [
					["Best angle", `${ideal.toFixed(1)}°`],
					["From zero", `${last(cold).toFixed(1)}°`],
					["With guess", `${last(start).toFixed(1)}°`],
				],
				insight:
					"For this simple cost the fitted rule, clipped at 20°, lands exactly on the best setting. Compare how long the other planner takes as the bend gets sharper.",
				axis: "Steps",
				series: [
					["With guess (°)", start],
					["From zero (°)", cold],
				],
			};
		},
	},
	{
		repo: "learning_rationality_in_potential_games",
		group: "Learning",
		title: "Read the rush hour",
		summary: "Work backward from a traffic split to infer the hidden cost of a route.",
		setup:
			"One hundred commuters choose a bridge or a bypass. Each extra driver adds 0.1 minute to their own route. The bypass takes 15 minutes before congestion. What bridge delay would explain the split you observed?",
		method:
			"Potential games can reveal preferences from observed decisions. This two-route inverse problem assumes both used routes take equal time at equilibrium. Solving that equality recovers the bridge’s base time, then predicts traffic after a delay.",
		controls: [
			["Bridge users", 10, 90, 65],
			["New bridge delay", 0, 8, 3, " min"],
		],
		run(n, d) {
			const base = 25 - 0.2 * n,
				split = Math.max(0, Math.round(n - 5 * d));
			return {
				metrics: [
					["Bridge base", `${base.toFixed(1)} min`],
					["New bridge users", split],
					["Switched", n - split],
				],
				insight:
					"Where the lines cross, neither route offers a faster trip. If the bridge is slower even when empty, everyone takes the bypass.",
				axis: "Drivers on bridge",
				series: [
					["Bridge after delay (min)", range(101).map((i) => base + d + i / 10)],
					["Bypass (min)", range(101).map((i) => 25 - i / 10)],
				],
			};
		},
	},
	{
		repo: "conformal_mip",
		group: "Reliability",
		title: "Stop the search early",
		summary: "Use past searches to decide when a delivery route is good enough.",
		setup:
			"A route planner keeps finding shorter trips. You want to finish within five minutes of the shortest route. Past runs tell you how optimistic the planner’s estimate was. Choose how often you are prepared to miss.",
		method:
			"The source calibrates a stopping cutoff from past runs. This analogy uses a one-sided conformal rank on 99 synthetic overestimates of quality. The error target assumes past and future searches come from the same process. A shift in today’s conditions can break that assumption.",
		controls: [
			["Miss tolerance", 1, 40, 10, "%"],
			["Today’s hidden error", 0, 50, 20, " tenths of a minute"],
		],
		run(r, e) {
			const errors = range(99).map((i) => 4 * ((i + 1) / 100) ** 2);
			const cutoff = 5 - errors[99 - r];
			const estimate = range(41).map((i) => 18 * 0.92 ** i),
				stop = estimate.findIndex((x) => x <= cutoff);
			const actual = estimate.map((x) => x + e / 10);
			return {
				metrics: [
					["Stop at round", stop],
					["Rounds saved", 40 - stop],
					["Extra minutes", actual[stop].toFixed(2)],
				],
				insight: `Stop once the estimate falls below ${cutoff.toFixed(2)} minutes. Today this ${actual[stop] <= 5 ? "meets" : "misses"} the five-minute goal. The hidden error is only revealed after stopping.`,
				axis: "Search round",
				series: [
					["Estimated gap (min)", estimate],
					["True gap (min)", actual],
					["Cutoff", actual.map(() => cutoff)],
				],
			};
		},
	},
	{
		repo: "data_driven_optimizer_guarantees",
		group: "Reliability",
		title: "How much testing is enough?",
		summary: "See how the number of trial runs changes what a success rate can tell you.",
		setup:
			"A scheduling program usually finishes before lunch. Hold its observed success rate steady and change how many independent tests you ran. How much confidence can you place in that rate?",
		method:
			"The repository studies generalization bounds, including learned solvers. Here a simpler one-sided Hoeffding bound applies to a fixed solver on independent, identically distributed trials. Each point is a separate hypothetical 95% lower bound.",
		controls: [
			["Batches of 100", 2, 20, 5],
			["Pass rate", 50, 100, 90, "%"],
		],
		run(n, p) {
			const bound = range(n).map((i) =>
				Math.max(0, p - 100 * Math.sqrt(Math.log(20) / (200 * (i + 1)))),
			);
			return {
				metrics: [
					["Tests", n * 100],
					["Observed", `${p}%`],
					["Lower bound", `${last(bound).toFixed(1)}%`],
				],
				insight:
					"Across repeated independent test sets of this size, at least 95% of bounds computed this way would sit at or below the true success rate. More trials narrow the gap.",
				axis: "Batches of 100 trials",
				xStart: 1,
				series: [
					["Lower bound (%)", bound],
					["Observed (%)", bound.map(() => p)],
				],
			};
		},
	},
	{
		repo: "mip_algo_verify",
		group: "Reliability",
		title: "Catch the missed case",
		summary: "Compare a handful of checks with every possible dial setting.",
		setup:
			"A controller can move a dial by at most one unit per update. For any whole-number target from 0 to 100, it requests 40% of the gap, capped at one. Can a few test targets reveal the largest final move?",
		method:
			"The control experiment verifies piecewise updates using mixed-integer optimization. Our finite example can enumerate all 101 inputs. The observed quantity is the size of the last adjustment, which can be small even when the goal is far away.",
		controls: [
			["Updates", 20, 100, 96],
			["Sampled targets", 2, 20, 3],
		],
		run(n, k) {
			const moves = range(101).map((x) => {
				let gap = x,
					move = 0;
				for (let i = 0; i < n; i++) {
					move = Math.min(1, 0.4 * gap);
					gap -= move;
				}
				return move;
			});
			const sample = Math.max(...range(k).map((i) => moves[Math.floor((101 * (i + 0.5)) / k)]));
			return {
				metrics: [
					["Sample max", sample.toFixed(3)],
					["True max", Math.max(...moves).toFixed(3)],
					["Cases checked", 101],
				],
				insight:
					"Try 96 updates with two samples. The evenly spaced sample centers miss the largest targets, where the controller may still be moving at full speed.",
				axis: "Target",
				series: [
					["Last move", moves],
					["Sample maximum", moves.map(() => sample)],
				],
			};
		},
	},
	{
		repo: "mip_fom_experiments",
		group: "Reliability",
		title: "Filter a noisy signal",
		summary: "Watch a noise filter settle and find the largest change it can still make.",
		setup:
			"Small signals can be background hiss. Each pass moves a reading halfway toward its input, then removes half the threshold, stopping at zero. What changes between the last two passes?",
		method:
			"The early verification experiments bound the last move of a soft-threshold algorithm called ISTA. We use a one-number version on all integer inputs from 0 to 100. A stable filter may still remove a quiet signal you wanted.",
		controls: [
			["Noise threshold", 0, 90, 30],
			["Passes", 1, 10, 3],
		],
		run(t, n) {
			const filtered = (k: number) => range(101).map((x) => Math.max(0, x - t) * (1 - 0.5 ** k));
			const a = filtered(n),
				b = filtered(n - 1);
			return {
				metrics: [
					["Zeroed inputs", t + 1],
					["Largest change", (last(a) - last(b)).toFixed(3)],
				],
				insight:
					"More passes bring the two curves together. The largest input changes the most. Raising the threshold makes the output quieter even when the filter has settled.",
				axis: "Raw strength",
				series: [
					["Latest output", a],
					["Previous output", b],
				],
			};
		},
	},
	{
		repo: "sdp_algo_verify",
		group: "Reliability",
		title: "Draw a safety envelope",
		summary: "Bound the motion of a two-axis stage for an entire disk of starting positions.",
		setup:
			"A positioning stage corrects half its horizontal offset and one fifth of its vertical offset each round. Its initial position is somewhere inside a disk. Compare one starting direction with the largest possible move.",
		method:
			"The source bounds the squared length of a final update using a semidefinite relaxation. For two independent axes and a unit disk we can compute the exact bound directly. The largest squared scale factor wins, so no search over directions is needed.",
		controls: [
			["Starting angle", 0, 90, 25, "°"],
			["Rounds", 2, 12, 5],
		],
		run(deg, n) {
			const t = (deg * Math.PI) / 180;
			const x = range(n).map((i) => (0.5 * 0.5 ** i) ** 2),
				y = range(n).map((i) => (0.2 * 0.8 ** i) ** 2);
			const bound = x.map((v, i) => Math.max(v, y[i])),
				sample = x.map((v, i) => v * Math.cos(t) ** 2 + y[i] * Math.sin(t) ** 2);
			return {
				metrics: [
					["Your final move", Math.sqrt(last(sample)).toFixed(4)],
					["Maximum", Math.sqrt(last(bound)).toFixed(4)],
				],
				insight:
					"Early on, horizontal motion sets the limit. Later, slow vertical correction dominates. Rotate the starting direction to see which one reaches the bound.",
				axis: "Round",
				xStart: 1,
				series: [
					["Maximum move", bound.map(Math.sqrt)],
					["Your move", sample.map(Math.sqrt)],
				],
			};
		},
	},
	{
		repo: "DisjunctiveSOS.jl",
		group: "Reliability",
		title: "Prove it in two halves",
		summary: "Split a puzzle into two regions to show a score can never be negative.",
		setup:
			"Two signed readings x and y earn a score of x² + y². Move either reading across zero to reveal a proof built for that region. The graph sweeps x while holding y still.",
		method:
			"DisjunctiveSOS checks exact polynomial identities. Here the split is the sign of xy. In either region we rewrite the score as a square plus a nonnegative correction. This intentionally simple example already has an obvious proof. Splitting becomes useful for harder polynomials.",
		controls: [
			["Reading x", -10, 10, 4],
			["Reading y", -10, 10, -3],
		],
		run(x, y) {
			const sign = x * y >= 0 ? 1 : -1;
			return {
				metrics: [
					["Square", (x - sign * y) ** 2],
					["Correction", 2 * Math.abs(x * y)],
					["Score", x * x + y * y],
				],
				insight:
					sign === 1
						? "Same sign or a zero. Use (x − y)² + 2xy. Both terms are at least zero."
						: "Opposite signs. Use (x + y)² − 2xy. Subtracting a negative product makes the correction positive.",
				axis: "Reading x",
				xStart: -10,
				series: [
					["Score", range(21).map((i) => (i - 10) ** 2 + y * y)],
					["Square part", range(21).map((i) => (Math.abs(i - 10) - Math.abs(y)) ** 2)],
					["Correction", range(21).map((i) => 2 * Math.abs((i - 10) * y))],
				],
			};
		},
	},
];
