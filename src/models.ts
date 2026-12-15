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
	study: string;
	method: string;
	ask: string;
	paper?: keyof typeof import("./papers.json");
	compare: [label: string, first: number, second: number];
	controls: Control[];
	run: (a: number, b: number) => Result;
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const avg = (a: number[]) => sum(a) / a.length;
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const best = (a: number[]) => a.indexOf(Math.min(...a));
const last = <T>(a: T[]) => a[a.length - 1];

// Each sensor observes its local source plus a quarter of the other source.
export function estimateSources(n: number, step: number) {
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
		title: "Trace the sources of air pollution",
		summary:
			"Two monitors pick up the same plume. How quickly can a model separate emissions from traffic and industry?",
		setup:
			"One monitor reads 90 units and the other 30. Each picks up its local source plus a quarter of the other source. Start with zero emissions and adjust the two estimates until the readings match.",
		study:
			"FOMTools lets researchers describe a repeated calculation once, analyze how quickly it settles and generate code for different processors. Its tutorial fits observations using contributions that cannot be negative. In the authors’ tests, formal checks exposed worst cases that sampling missed.",
		method:
			"This demonstration uses the tutorial’s projected gradient step. It reduces the sum of squared discrepancies and clips negative estimates to zero. The mixing rates are invented and fixed. Real source attribution would need independent evidence about transport and measurement error.",
		ask: "How do the accuracy checks change if the model of how pollution travels is itself uncertain?",
		compare: ["Try a larger step", 8, 140],
		paper: "2610.26743",
		controls: [
			["Adjustments", 1, 24, 8],
			["Step size", 5, 140, 110, "%"],
		],
		run(n, s) {
			const path = estimateSources(n, s / 100),
				{ a, b, loss } = last(path);
			return {
				metrics: [
					["Traffic", a.toFixed(1)],
					["Industry", b.toFixed(1)],
					["Error", loss.toFixed(2)],
				],
				insight: `The model predicts monitor readings of ${(a + b / 4).toFixed(1)} and ${(b + a / 4).toFixed(1)}. ${s >= 128 ? "Large updates keep overshooting. Watch how the source estimates swing as you add steps." : `The combined error has fallen by ${pct(1 - loss / path[0].loss)}. An exact fit would assign 88 units to traffic and 8 to industry.`}`,
				axis: "Adjustments",
				series: [
					["Monitor error", path.map((p) => p.loss)],
					["Small steps (20%)", estimateSources(n, 0.2).map((p) => p.loss)],
				],
			};
		},
	},
	{
		repo: "rand_nla_fom",
		group: "Speed",
		title: "Balance a city’s water supply",
		summary:
			"Does solving every intermediate equation precisely improve the final allocation enough to justify the work?",
		setup:
			"Six districts need between one and six million liters a day. Each pump delivers a different volume per unit of effort. Choose when the planner can move to the next round, then compare the remaining supply mismatch with a strict calculation.",
		study:
			"A city may need to recalculate water allocations many times. This project studies a calculation inside another calculation. A randomized method can update one equation at a time. The outer solver accepts an approximate answer when its error is small relative to the size of the next step. That ties the amount of work to the progress still possible.",
		method:
			"This miniature Douglas–Rachford solver uses six independent pumps and repeats the same random sequence for both runs. The mismatch combines six flow errors as a Euclidean distance. We count equation updates. Real networks have shared pipes, and checking the stopping rule also takes time.",
		ask: "When the equations are coupled, do fewer updates still reduce elapsed time at the same final accuracy?",
		compare: ["Try the strict rule", 0, 10],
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
					["Mismatch", `${(1000 * last(a.gaps)).toFixed(1)} kL/d`],
				],
				insight: `The strict rule took ${b.work} updates and left a mismatch of ${(1000 * last(b.gaps)).toFixed(1)} thousand liters per day. Your rule took ${a.work} updates and left ${(1000 * last(a.gaps)).toFixed(1)} thousand. A looser rule can change which equations get updated next.`,
				axis: "Rounds",
				xStart: 1,
				series: [
					["Your error (ML/day)", a.gaps],
					["Strict error (ML/day)", b.gaps],
				],
			};
		},
	},
	{
		repo: "fomtools_experiments",
		group: "Speed",
		title: "What does “162× faster” mean?",
		summary:
			"Separate the gains from translating a solver into C from those of tuning the generated code.",
		setup:
			"The researchers timed 200 steps of the same algorithm in Python with NumPy, in generated C and in tuned C. Choose a task and a number of runs. The bars project how long that batch would take at the recorded rates.",
		study:
			"The FOMTools team asked whether an AI coding agent could translate and tune numerical routines while preserving the calculation. They compared outputs against a reference on sampled inputs. The timing table covers sparse signal recovery, network optimization and control.",
		method:
			"The authors report median speedups over three code generation runs on an Apple M4 Pro. Dividing two median times can give a different number. The bars assume constant time per solve and exclude setup. These measurements apply to the tested implementations and hardware.",
		ask: "How much of the gain remains against hand-tuned C, including the cost of generating and validating the code?",
		compare: ["Compare signal recovery", 0, 10],
		paper: "2610.26743",
		controls: [
			["Task", 0, 7, 2, "", names],
			["Runs", 1, 100, 10, "k"],
		],
		run(i, n) {
			const { low, median, high } = timings[i];
			const times = timings[i].times.map((t) => (t * n) / 1000);
			return {
				metrics: [
					["Original", `${times[0].toFixed(2)} s`],
					["Tuned", `${times[2].toFixed(3)} s`],
					["Median gain", `${median.toFixed(1)}×`],
				],
				insight: `Across three runs, speedups ranged from ${low.toFixed(1)}× to ${high.toFixed(1)}×. The median was ${median.toFixed(1)}×. Dividing the two projected times gives ${(times[0] / times[2]).toFixed(1)}×. The middle run for Python can differ from the middle run for C.`,
				axis: "Estimated total time",
				bars: ["Python", "Generated C", "Tuned C"],
				series: [["Seconds", times]],
			};
		},
	},
	{
		repo: "dro_pep",
		group: "Reliability",
		title: "Can a forecast handle more heat waves?",
		summary:
			"An update that works in mild weather can amplify errors during heat waves. Test a shift in the mix of days.",
		setup:
			"A power demand model starts each day 10 megawatts off target. On hot days it responds three times as strongly to a correction. Hot days made up 10% of the training mix. Raise their possible share and compare the typical error after six updates.",
		study:
			"DRO-PEP asks how much confidence to place in performance on a sample of problems. It bounds performance over a range of plausible problem distributions. In tests including credit scoring, the authors report that using data narrowed the gap between worst-case predictions and observed performance.",
		method:
			"Here the error shrinks or grows by a fixed factor for each type of day. The expected squared error varies linearly with the share of hot days, so the worst mix lies at one end of the range. We take the square root to express this error in megawatts. The two types of days are synthetic.",
		ask: "What evidence determines which future distributions count as plausible, and how sensitive is the bound to that choice?",
		compare: ["Try a 50% step", 50, 50],
		paper: "2511.17834",
		controls: [
			["Max. hot days", 10, 100, 50, "%"],
			["Step size", 20, 75, 63, "%"],
		],
		run(d, s) {
			const loss = (p: number) =>
				range(7).map(
					(i) => 100 * ((1 - p) * (1 - s / 100) ** (2 * i) + p * (1 - (3 * s) / 100) ** (2 * i)),
				);
			const base = loss(0.1),
				worst = loss(d / 100).map((x, i) => Math.max(base[i], x));
			return {
				metrics: [
					["Usual error", `${Math.sqrt(last(base)).toFixed(2)} MW`],
					["Worst mix", `${Math.sqrt(last(worst)).toFixed(2)} MW`],
				],
				insight: `On hot days each update ${s === 50 ? "halves the error, just as it does on mild days" : `${s > 66 ? "amplifies" : "shrinks"} the error by ${pct(Math.abs(1 - Math.abs(1 - (3 * s) / 100)))}`}. ${s > 50 ? "More hot days can make a setting that looked good in testing less reliable." : "The original mix already gives the worst average error in this range."}`,
				axis: "Adjustments",
				series: [
					["Worst mix (MW)", worst.map(Math.sqrt)],
					["Usual mix (MW)", base.map(Math.sqrt)],
				],
			};
		},
	},
	{
		repo: "cvxro",
		group: "Planning",
		title: "Schedule buses on uncertain solar power",
		summary:
			"A transit agency must publish a timetable before it knows how much electricity its depot will generate.",
		setup:
			"The solar forecast covers 100 electric bus trips of equal length. Clouds could cut output by up to 40%. Choose how much of a shortfall to plan for, then set the loss that actually occurs. The depot has no backup supply in this scenario.",
		study:
			"CVXRO lets modelers express uncertainty directly in the constraints on a decision. A robust plan must remain feasible for every outcome inside the chosen range. That gives the range itself an important policy role. A wider range can mean less service on the published timetable.",
		method:
			"With one energy constraint and identical trips, the lowest allowed output sets capacity. Actual output can fall outside the assumed range. A transit study would also need route demand, battery reserves and charging schedules. The linked paper describes related work on learning uncertainty sets.",
		ask: "Who decides how much uncertainty to cover, and which communities lose service when the timetable shrinks?",
		compare: ["Cover the full 40% loss", 40, 30],
		paper: "2305.19225",
		controls: [
			["Planned shortfall", 0, 40, 20, "%"],
			["Actual loss", 0, 40, 30, "%"],
		],
		run(p, a) {
			return {
				metrics: [
					["Scheduled", 100 - p],
					["Operated", 100 - Math.max(p, a)],
					["Canceled", Math.max(0, a - p)],
				],
				insight: `The published timetable leaves out ${p} of 100 possible trips. ${p >= a ? `Every scheduled trip runs, with enough energy left for ${p - a} more.` : `The agency still has to cancel ${a - p} trips because the shortfall exceeded the reserve.`}`,
				axis: "Bus trips",
				bars: ["Forecast", "Scheduled", "Actual capacity"],
				series: [["Trip capacity and schedule", [100, 100 - p, 100 - a]]],
			};
		},
	},
	{
		repo: "l2ws",
		group: "Learning",
		title: "Keep a coastal survey on course",
		summary: "Can a drone use past flights to line up repeat surveys of an eroding shoreline?",
		setup:
			"Researchers want to photograph the same strip of coast after a storm. Their planner gets three corrections to offset wind drift. Compare starting at zero with a prediction from five earlier flights. A negative gust pushes against the reported wind.",
		study:
			"L2WS trains a neural network to supply a solver’s first guess, called a warm start. Training looks at how well the solver performs after further steps. The project includes quadcopter control and image deblurring, two settings where similar problems recur. The authors report reductions in both iteration count and elapsed time in their tests.",
		method:
			"Here a straight line fitted to five synthetic flights predicts sideways drift. Each correction removes 40% of the error. The chart compares the two starting points under an identical update rule. The model omits aircraft dynamics and image registration.",
		ask: "How often does a learned start make an unfamiliar case worse, even when it helps the average case?",
		compare: ["Reverse the drift", 12, -8],
		paper: "2309.07835",
		controls: [
			["Reported wind", 1, 20, 12, " km/h"],
			["Gust drift", -10, 10, 2, " m"],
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
				insight: `After three corrections the survey line is off by ${errors(guess)[3].toFixed(2)} m with the prediction and ${errors(0)[3].toFixed(2)} m from zero. ${errors(guess)[3] > errors(0)[3] ? "The gust made the historical relationship misleading." : "The starting point changes how much work is left for the same solver."}`,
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
		title: "Which power peaks disappear?",
		summary:
			"A grid operator compresses a stream of demand readings. Can the summary preserve the average and still hide spikes?",
		setup:
			"A regional grid flags demand above 75 megawatts (MW) for further study. Each minute, a reading joins the nearest group and updates its average. Change the number of groups and see which high readings disappear in the reconstruction.",
		study:
			"The authors use online clustering to keep an optimization problem from growing with every observation. In portfolio and classification tests, they report more than a tenfold reduction in total computation time with little loss in solution quality. The question is which details a decision can afford to lose.",
		method:
			"The demonstration keeps a count and a running mean per group. The chart reconstructs past readings using final group means, so it is a retrospective comparison. It omits the paper’s second clustering level and robust decision rule. The threshold is illustrative.",
		ask: "Which rare observations matter most to the final decision, and how does the method preserve their influence?",
		compare: ["Compress to one group", 65, 1],
		paper: "2504.08097",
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
			const missed = raw.filter((v, i) => v > 75 && fit[i] <= 75).length;
			const falseAlarms = raw.filter((v, i) => v <= 75 && fit[i] > 75).length;
			return {
				metrics: [
					["Values kept", k],
					["Missed peaks", missed],
					["False alarms", falseAlarms],
				],
				insight: `Demand exceeded 75 MW in ${raw.filter((v) => v > 75).length} of ${n} minutes. The summary misses ${missed} of those minutes and flags ${falseAlarms} others incorrectly. Both series still average ${avg(raw).toFixed(2)} MW.`,
				axis: "Minute",
				xStart: 1,
				series: [
					["Demand (MW)", raw],
					["Reconstruction", fit],
					["Threshold", fit.map(() => 75)],
				],
			};
		},
	},
	{
		repo: "mro_experiments",
		group: "Planning",
		title: "Where should a rural clinic go?",
		summary:
			"Grouping households can simplify a location decision. Compare the average journey with the longest one.",
		setup:
			"Households live along a 100 km road. A county wants to minimize the mean distance to a clinic. Compare every kilometer marker using individual addresses, then repeat using neighborhood centers. Change the size of the eastern community.",
		study:
			"Mean robust optimization groups observations and allows uncertainty around their centers. The researchers study when this reduces the size of a problem while preserving decision quality. Their paper identifies conditions under which clustering leaves the optimum unchanged. The clinic example shows why that conclusion needs conditions.",
		method:
			"Here each household counts equally. We group sorted addresses into roughly equal slices and weight each center by its population. This isolates compression without the uncertainty sets. Tied sites go to the lowest kilometer marker. Mean distance alone cannot capture equitable access.",
		ask: "Would the same site win if the county limited the distance any household had to travel?",
		compare: ["Use one regional average", 1, 9],
		paper: "2207.10820",
		controls: [
			["Neighborhoods", 1, 10, 3],
			["Eastern households", 2, 20, 9],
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
					["Grouped site", `${best(rough)} km`],
					["Exact site", `${best(all)} km`],
					["Extra travel", `${(all[best(rough)] - Math.min(...all)).toFixed(2)} km`],
				],
				insight: `At the grouped site, the mean trip is ${all[best(rough)].toFixed(1)} km and the longest is ${Math.max(...homes.map((h) => Math.abs(h - best(rough))))} km. Using every address brings the mean to ${Math.min(...all).toFixed(1)} km and the longest trip to ${Math.max(...homes.map((h) => Math.abs(h - best(all))))} km. A lower mean can leave some households farther away.`,
				axis: "Clinic location (km)",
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
		title: "Plan school meals under uncertain attendance",
		summary: "What changes when a last-minute replacement meal costs more than a surplus lunch?",
		setup:
			"A district has 16 days of attendance records for a small school. Each unused meal costs $1. The school can buy replacements for any shortfall. Set their extra cost and choose how many lunches to prepare each morning.",
		study:
			"The researchers learn which uncertainties to plan for by evaluating the decisions they produce. Their inventory work asks how much protection to build into an order when the costs of too much and too little differ. The authors report better results on held-out examples than the traditional approaches they compared against.",
		method:
			"We check every batch from zero to 100 meals on the same 16 synthetic days. The least costly batch is a historical comparison. The research also models context and tests how learned uncertainty sets generalize to new cases.",
		ask: "Would the ordering rule still save money at schools with different attendance patterns and different access to replacement meals?",
		compare: ["Try $8 replacements", 8, 60],
		paper: "2305.19225",
		controls: [
			["Replacement cost", 1, 12, 4, " $"],
			["Meals prepared", 30, 100, 60],
		],
		run(c, n) {
			const cost = range(101).map((q) => avg(days.map((d) => (d > q ? (d - q) * c : q - d))));
			const q = best(cost);
			return {
				metrics: [
					["Daily cost", `$${cost[n].toFixed(2)}`],
					["Best batch", q],
					["Best cost", `$${cost[q].toFixed(2)}`],
				],
				insight: `Across 16 days, this plan leaves ${sum(days.map((v) => Math.max(0, n - v)))} meals unused and calls for ${sum(days.map((v) => Math.max(0, v - n)))} replacements. Choosing ${q} meals per day would save $${((cost[n] - cost[q]) * days.length).toFixed(0)} on this sample.`,
				axis: "Meals prepared",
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
		title: "Calibrate a satellite sensor",
		summary:
			"Can a sequence of corrections learned on earlier instruments transfer to a new sensor?",
		setup:
			"A satellite team starts with a calibration error of 100 units. Each instrument responds differently to the same adjustment. Compare a repeating pair of corrections with one fixed correction. The new sensor can fall outside the training range of 1 to 2.",
		study:
			"The researchers learn settings that control how an optimization algorithm takes each step. A schedule learned across related problems could reduce repeated tuning. In their tests, including regression and filtering, the authors used just ten problem instances to train the settings for each example.",
		method:
			"Here we test every pair of step sizes from 0.1 to 1 in tenths on three simulated sensors. The best pair and best fixed step minimize mean squared error after two updates. A round repeats two updates. Performance on a new sensor can favor either strategy.",
		ask: "What happens when a sensor responds more strongly than any instrument represented during training?",
		compare: ["Test a familiar sensor", 15, 2],
		paper: "2411.15717",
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
					["Fixed step", flat[0]],
					["Pair error", last(track(pair)).toFixed(2)],
				],
				insight: `After ${2 * n} updates, the fixed step leaves ${last(track(flat)).toFixed(2)} units of error and the learned pair leaves ${last(track(pair)).toFixed(2)}. ${r > 20 || r < 10 ? "This sensor falls outside the training range. A schedule can amplify errors under unfamiliar conditions." : "Both settings were tuned on the same three sensors. Only the pair can change step size between updates."}`,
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
		title: "Steering under a computing deadline",
		summary:
			"A vehicle simulator has time for only a few calculations per turn. Can it spend them refining a prediction?",
		setup:
			"An electric shuttle simulator penalizes both missing a bend and turning too sharply. Its steering limit is 20°. Set a bend and a calculation budget. Compare the best angle in this model with two plans that start from different guesses.",
		study:
			"The team trains a network through a sequence of solver steps for quadratic problems, where costs can include squared errors. A vehicle control example explores whether the solver can make better use of a short time budget by starting from experience. The authors report needing fewer steps for high-quality solutions in three real-time applications.",
		method:
			"The cost here is squared tracking error plus half the squared steering angle. A line fitted to four solved bends predicts an initial angle. Each update closes 45% of the gap to the unrestricted optimum before clipping. The angles describe a numerical objective, with no vehicle dynamics.",
		ask: "Does the time to make the prediction offset the solver time it saves on the target hardware?",
		compare: ["Allow eight updates", 26, 8],
		paper: "2212.08260",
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
			const bends = [10, 20, 30, 40];
			const slope = sum(bends.map((x) => x * Math.min(20, x / 1.5))) / sum(bends.map((x) => x * x));
			const start = steer(Math.min(20, b * slope)),
				cold = steer(0);
			return {
				metrics: [
					["Best angle", `${ideal.toFixed(1)}°`],
					["From zero", `${last(cold).toFixed(1)}°`],
					["With guess", `${last(start).toFixed(1)}°`],
				],
				insight: `At the deadline, the estimate from past bends is ${Math.abs(last(start) - ideal).toFixed(2)}° from the optimum. Starting at zero leaves a gap of ${Math.abs(last(cold) - ideal).toFixed(2)}°. With enough time both approaches target the same angle.`,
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
		title: "Predict the cost of a bridge delay",
		summary:
			"Use traffic counts to infer travel times, then estimate how construction would redistribute congestion.",
		setup:
			"Of 100 commuters, some take a bridge and the rest take a bypass. Each driver adds 0.1 minute to their route. The empty bypass takes 15 minutes. Set the observed split, then introduce a bridge delay and watch the new crossing point.",
		study:
			"In a congestion game, one traveler’s decision changes the costs facing everyone else. The authors work backward from observed choices to estimate what participants are optimizing. They tested their estimates on new examples of congestion and competition between firms. The key test is whether inferred preferences predict choices beyond those used to fit the model.",
		method:
			"Our two-route model infers the uncongested bridge time by assuming the two used routes take equally long. It assumes identical preferences and no tolls. Other assumptions could explain the same traffic counts. The new split is a model prediction.",
		ask: "Which additional observations would distinguish a preference for shorter journeys from a preference for avoiding tolls?",
		compare: ["Add eight minutes at the bridge", 65, 8],
		paper: "2303.11188",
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
				insight: `The model shifts ${n - split} commuters to the bypass. Travel time goes from ${(25 - n / 10).toFixed(1)} to ${(25 - split / 10).toFixed(1)} minutes. In total, commuters lose ${(n - split) * 10} minutes each rush hour.`,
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
		title: "When should a food bank stop planning?",
		summary:
			"A dispatcher needs a short route and an early departure. How much search time is worth another minute saved?",
		setup:
			"A food bank wants a route within five minutes of the shortest possible trip. Each search round takes 15 seconds. Set the tolerated miss rate using past searches, then reveal how optimistic today’s estimate was. Compare departure time and driving time together.",
		study:
			"The researchers use conformal prediction to calibrate a stopping rule for mixed-integer optimization, where choices can include yes-or-no decisions. A solver can spend longer proving a solution is good than finding it. Clarke and Stellato report cutting solve time by over 60% on the benchmark families they tested.",
		method:
			"We rank 99 synthetic errors to choose a cutoff. The intended miss rate assumes that future cases are comparable to calibration cases. Today’s hidden error is constant across rounds. The delivery scenario illustrates the tradeoff and does not reproduce the benchmark problems.",
		ask: "How does the stopping rule perform on a new family of problems or after a change in the solver?",
		paper: "2602.01476",
		compare: ["Reveal a larger hidden error", 10, 45],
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
				insight: `Stopping at round ${stop} ${actual[stop] <= 5 ? "meets" : "misses"} the driving target. It saves ${((40 - stop) / 4).toFixed(2)} minutes of planning but adds ${(actual[stop] - last(actual)).toFixed(2)} minutes on the road compared with searching all 40 rounds. The dispatcher only learns the true gap afterward.`,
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
		title: "Can a timetable recover on time?",
		summary:
			"A rail scheduler meets most deadlines in testing. How much evidence supports a claim about its next disruption?",
		setup:
			"A dispatch team wants a revised timetable within one minute in at least 90% of disruptions. Choose the observed success rate and the number of independent test cases. See whether a 95% lower confidence bound clears that target.",
		study:
			"The authors ask what a finite set of tests can establish about performance on unseen problems. They derive bounds for conventional and learned algorithms under a fixed step budget, with applications in control and signal processing. For conventional solvers, their tests yielded tighter performance estimates than worst-case analysis.",
		method:
			"This illustration uses a simpler one-sided Hoeffding bound for a fixed scheduler. For repeated independent samples from the same distribution, at least 95% of bounds at a fixed sample size would lie at or below the true rate. Selecting a scheduler after seeing these tests changes that interpretation.",
		ask: "Were the test cases independent of the data used to choose the algorithm, and which disruptions were absent?",
		compare: ["Test 2,000 disruptions", 20, 95],
		paper: "2404.13831",
		controls: [
			["Batches of 100", 2, 20, 5],
			["Pass rate", 50, 100, 95, "%"],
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
				insight: `On ${n * 100} cases, the scheduler met ${n * p} deadlines. The 95% lower bound ${last(bound) >= 90 ? "reaches the 90% target." : "falls short of 90%, so these tests alone cannot establish the target."} A different mix of disruptions could change the result.`,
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
		title: "Can a grid planner miss the worst case?",
		summary:
			"A battery dispatch model looks settled in sample tests. Check all 101 requests before drawing a conclusion.",
		setup:
			"A planner revises a proposed battery output from zero toward a request between 0 and 100 megawatts (MW). Each update closes 40% of the gap, capped at 1 MW. Compare the largest final revision in a sample with the largest across every whole-number request.",
		study:
			"The researchers encode the steps of a solver as a second optimization problem. Its job is to find the input that produces the largest remaining update after a fixed number of steps. Mixed-integer constraints capture rules such as clipping a proposed adjustment at a limit.",
		method:
			"This small model checks every integer request directly and compares them with evenly spaced sample centers. A final revision measures how much the plan is changing. It does not establish whether a physical battery can supply the requested power.",
		ask: "How much does verifying an entire range of inputs cost compared with sampling, and when can that expense be shared across future decisions?",
		compare: ["Check more samples", 96, 20],
		paper: "2412.11330",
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
				insight: `The largest final change among the ${k} sample requests is ${sample.toFixed(3)} MW. The 100 MW request still needs a revision of ${last(moves).toFixed(3)} MW. ${sample < last(moves) ? "Sampling misses the worst case." : "The sample captures the worst case here."}`,
				axis: "Requested power (MW)",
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
		title: "When a filter erases a faint signal",
		summary:
			"A radio telescope pipeline can settle on a stable answer while suppressing the very signal astronomers seek.",
		setup:
			"Researchers inject a synthetic signal of strength 25 to test a filter. Each pass moves the estimate halfway toward the reading and subtracts half the noise threshold, stopping at zero. Compare the last two passes across input strengths from 0 to 100.",
		study:
			"The verification work studies algorithms for finding sparse patterns in data. One method, ISTA, repeatedly shrinks small estimates toward zero. The authors bound how much an estimate could still change after a given number of passes.",
		method:
			"We compute the exact result for a single nonnegative reading at every integer strength. A small final change indicates that the algorithm has settled. Establishing whether an astronomical source is real would require a noise model and independent observations.",
		ask: "How often does a numerically stable answer still miss weak signals in tests with known ground truth?",
		compare: ["Lower the threshold to 10", 10, 3],
		paper: "2412.11330",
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
					["Test signal", a[25].toFixed(2)],
					["Zeroed inputs", t + 1],
					["Max. change", (last(a) - last(b)).toFixed(3)],
				],
				insight: `The injected signal started at 25. ${t >= 25 ? "The filter removes it completely, regardless of how many passes you run." : `The output is ${a[25].toFixed(2)} and will approach ${25 - t} with more passes.`} Extra passes settle the estimate without restoring what the threshold removed.`,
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
		title: "How steady is a microscope stage?",
		summary:
			"One sample appears still enough to image. Can the same claim hold for every starting position?",
		setup:
			"A microscope stage starts within one micrometer of its target. Each round corrects half the horizontal offset and a fifth of the vertical one. Compare one direction at the edge of that disk with the worst possible final move. The imaging team sets a 50 nanometer limit.",
		study:
			"The authors use semidefinite optimization to bound a solver’s performance over a whole set of starting points. They preserve information about the initial conditions, which can make a worst-case estimate more useful than a bound that ignores those conditions.",
		method:
			"Independent axes let us compute the exact maximum directly. The larger of the two axis movements sets the bound. This measures the final adjustment in a simplified model. Real image quality also depends on vibration, drift and exposure time.",
		ask: "How close are the computed bounds to the largest movement the researchers can actually produce?",
		compare: ["Allow eight rounds", 25, 8],
		paper: "2403.03331",
		controls: [
			["Starting angle", 0, 90, 25, "°"],
			["Rounds", 2, 12, 5],
		],
		run(deg, n) {
			const t = (deg * Math.PI) / 180;
			const x = range(n).map((i) => (0.5 * 0.5 ** i) ** 2),
				y = range(n).map((i) => (0.2 * 0.8 ** i) ** 2);
			const bound = x.map((v, i) => 1000 * Math.sqrt(Math.max(v, y[i]))),
				sample = x.map((v, i) => 1000 * Math.sqrt(v * Math.cos(t) ** 2 + y[i] * Math.sin(t) ** 2));
			return {
				metrics: [
					["Your final move", `${last(sample).toFixed(1)} nm`],
					["Maximum", `${last(bound).toFixed(1)} nm`],
				],
				insight: `The selected direction ${last(sample) <= 50 ? "meets" : "exceeds"} the 50 nm limit. ${last(bound) <= 50 ? "Every point in the disk now meets it." : "Some starting points still exceed it. The vertical correction decays more slowly, so it eventually sets the limit."}`,
				axis: "Round",
				xStart: 1,
				series: [
					["Maximum (nm)", bound],
					["Selected (nm)", sample],
					["Limit", sample.map(() => 50)],
				],
			};
		},
	},
	{
		repo: "DisjunctiveSOS.jl",
		group: "Reliability",
		title: "Can a damping model create energy?",
		summary:
			"Testing a simulated material at a million velocities still leaves gaps. A short proof can cover every pair.",
		setup:
			"Two parts of a material move at signed velocities x and y. A proposed damping law says the energy lost per unit time is x² + xy + y². If that value could go negative, the model would add energy. Reverse one velocity to see why the proof changes.",
		study:
			"Disjunctive sums of squares split a difficult inequality into regions. Each region gets a separate identity made from terms whose signs are known. The Julia package checks polynomial identities using exact arithmetic, avoiding roundoff in the final proof.",
		method:
			"Here the regions depend on the sign of xy. Both formulas cover zero and together establish nonnegative loss for every real pair, including values outside the chart. This simple polynomial also admits a direct proof. Establishing the sign alone cannot validate a material model.",
		ask: "For which polynomials does dividing the domain make a proof possible when a single sum of squares fails?",
		paper: "2605.28674",
		compare: ["Reverse the second velocity", 4, 3],
		controls: [
			["Velocity x", -10, 10, 4],
			["Velocity y", -10, 10, -3],
		],
		run(x, y) {
			const square = (v: number) => (v * y >= 0 ? v - y : v + y) ** 2;
			const correction = (v: number) => (v * y >= 0 ? 3 * v * y : -v * y);
			const loss = (v: number) => v * v + v * y + y * y;
			const speeds = range(21).map((i) => i - 10);
			return {
				metrics: [
					["Square", square(x)],
					["Correction", correction(x)],
					["Energy loss", loss(x)],
				],
				insight:
					x * y >= 0
						? "For xy ≥ 0, rewrite the loss as (x − y)² + 3xy. Both terms are nonnegative. Flip one sign to see the other half of the proof."
						: "For xy < 0, rewrite the loss as (x + y)² − xy. The last term adds a positive amount. Together the two cases rule out negative loss at any velocity.",
				axis: "Velocity x",
				xStart: -10,
				series: [
					["Energy loss", speeds.map(loss)],
					["Square", speeds.map(square)],
					["Correction", speeds.map(correction)],
				],
			};
		},
	},
];
