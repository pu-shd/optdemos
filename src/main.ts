import papers from "./papers.json";
import { cue } from "./cues.ts";
import "@fontsource-variable/manrope/index.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./style.css";
import { demos, type Demo } from "./models.ts";
import { arrow, replay, landscape, artwork } from "./art.ts";
import sources from "./sources.json";

const root = document.querySelector("main") as HTMLElement;
const el = (id: string) => document.getElementById(id) as HTMLElement;
const number = (i: number) => String(i + 1).padStart(2, "0");
const url = (d: Demo) => `https://github.com/stellatogrp/${d.repo}`;
const measured = (d: Demo) => d.repo === "fomtools_experiments";
let filter = "All",
	query = "";
const groups = ["All", ...new Set(demos.map((d) => d.group))];
function home() {
	root.innerHTML = `<section class="hero">
 <div class="intro"><div class="eyebrow">18 interactive demonstrations</div>
 <h1>The science of <br><em>better decisions</em></h1>
 <p>Explore Stellato Group research in optimization. Test assumptions, interpret results and find questions to ask the authors.</p>
 <a href="#demonstrations" class="cta">Explore demonstrations ${arrow}</a></div>
 <div class="terrain">${landscape()}
 <button class="replay" id="replay">${replay} Replay</button></div>
 </section>
 <section id="demonstrations"><div class="titlebar"><h2>Demonstrations <sup>18</sup></h2>
 <label class="search"><svg width="19" height="19" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6"/><path d="M13 13l5 5"/></svg><input type="search" id="query" placeholder="Search demonstrations" aria-label="Search demonstrations"></label></div>
 <div id="filters">${groups.map((g) => `<button>${g}</button>`).join("")}</div>
 <div class="grid" id="cards"></div><div role="status" class="sr" id="matches"></div></section>`;
	el("replay").onclick = () => {
		const trace = root.querySelector(".trace") as SVGElement;
		trace.replaceWith(trace.cloneNode(true));
	};
	const search = el("query") as HTMLInputElement;
	search.value = query;
	const buttons = el("filters").querySelectorAll("button");
	function refresh() {
		for (const b of buttons) b.setAttribute("aria-pressed", String(filter === b.textContent));
		const cards = demos
			.map((d, i) => {
				if (
					(filter !== "All" && filter !== d.group) ||
					![d.title, d.summary, d.repo, d.group, d.setup, d.study, d.method]
						.join(" ")
						.toLowerCase()
						.includes(query.toLowerCase().trim())
				)
					return "";
				return `<a class="card" href="#demo/${d.repo}"><div class="art">${artwork(i)}
 <span class="num">${number(i)}</span><span class="open">${arrow}</span></div>
 <div class="copy"><div class="tag">${d.group}${measured(d) ? " · Benchmark data" : ""}</div><h3>${d.title}</h3><p>${d.summary}</p></div></a>`;
			})
			.filter(Boolean);
		el("cards").innerHTML =
			cards.join("") ||
			'<div class="empty">No matching demonstrations. <button id="clear">Clear filters</button></div>';
		el("matches").textContent = `${cards.length} results`;
		if (!cards.length)
			el("clear").onclick = () => {
				filter = "All";
				search.value = "";
				query = "";
				refresh();
				search.focus();
			};
	}
	search.oninput = () => {
		query = search.value;
		refresh();
	};
	buttons.forEach((b, i) => {
		b.onclick = () => {
			filter = groups[i];
			refresh();
		};
	});
	refresh();
}

const colors = ["#00765c", "#c34c20", "#6443bc"];
function chart({ series, axis, bars, xStart = 0 }: ReturnType<Demo["run"]>) {
	const peak = Math.max(0.001, ...series.flatMap((s) => s[1]));
	const len = series[0][1].length;
	const x = (i: number) => 60 + (484 * i) / (len - 1);
	const y = (v: number) => 228 - (198 * v) / peak;
	const fmt = (v: number) => Number(v.toPrecision(3)).toString();
	const legend = series
		.map(([name], i) => `<span style="--color:${colors[i]}">${name}</span>`)
		.join("");
	const plot = bars
		? bars
				.map((name, i) => {
					const v = series[0][1][i];
					return `<div class="bar"><b>${name}</b> ${axis === "Bus trips" ? `${v} trips` : `${v.toFixed(3)} s`}<div><i style="width:${(100 * v) / peak}%"></i></div></div>`;
				})
				.join("")
		: `<svg role="img" aria-label="${series.map(([name, values]) => `${name} from ${fmt(values[0])} to ${fmt(values[values.length - 1])}`).join(". ")}" viewBox="0 0 580 268">
 ${[0, 0.25, 0.5, 0.75, 1].map((f) => `<path stroke="#d6dfdb" d="M60 ${y(peak * f)}h484"/><text x="49" y="${y(peak * f) + 5}" text-anchor="end">${fmt(peak * f)}</text>`).join("")}
 ${Array.from(new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round((len - 1) * f))))
		.map((i) => `<text x="${x(i)}" y="255" text-anchor="middle">${i + xStart}</text>`)
		.join("")}
 ${series.map(([, a], j) => `<polyline fill="none" stroke="${colors[j]}" stroke-width="3.5" stroke-linejoin="round" stroke-dasharray="${["none", "8 5", "3 5"][j]}" points="${a.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/><circle cx="544" cy="${y(a[len - 1])}" r="5" fill="${colors[j]}"/>`).join("")}</svg>`;
	return `<div class="legend">${legend}</div>${plot}<div class="axis">${axis}</div>`;
}
function detail(d: Demo) {
	const i = demos.indexOf(d),
		src = sources[d.repo],
		next = demos[(i + 1) % demos.length];
	document.title = `${d.title} — OptDemos`;
	root.innerHTML = `<article><a class="back" href="#demonstrations">← All demonstrations</a>
 <div class="eyebrow">${number(i)} / ${d.group} · ${measured(d) ? "Benchmark data" : "Illustrative scenario"}</div><h1>${d.title}</h1>
 <p class="setup">${d.setup}</p>
 <div class="workbench"><section class="settings"><div class="titlebar"><h2>Try it</h2><button id="reset">${replay} Reset</button></div>
 ${d.controls.map(([name, min, max, start, , opts], j) => `<label for="c${j}">${name}<output for="c${j}" id="o${j}"></output></label>${opts ? `<select id="c${j}">${opts.map((opt, k) => `<option value="${k}">${opt}</option>`).join("")}</select>` : `<input id="c${j}" type="range" min="${min}" max="${max}" value="${start}">`}`).join("")}
 <button id="compare"></button><div id="metrics" aria-live="polite"></div><div id="cue"></div></section>
 <section class="plot"><div id="graph"></div><p aria-live="polite" id="insight"></p></section></div>
 <div class="notes"><section class="context"><h2>What the researchers study</h2><p>${d.study}</p>
 <h2>${measured(d) ? "How to read the benchmark" : "How the demonstration simplifies it"}</h2><p>${d.method}</p></section>
 <aside class="sources"><div class="eyebrow">Ask the researchers</div><p>${d.ask}</p>
 <div class="eyebrow">Primary sources</div>
 ${d.paper ? `<a href="https://arxiv.org/abs/${d.paper}">${papers[d.paper]} (arXiv) ↗</a>` : d.repo === "rand_nla_fom" ? `<a href="${url(d)}/blob/${src.sha}/tex/General_inexactness.pdf">Expected Inner Work of Inexact Proximal Point Methods (draft) ↗</a>` : ""}
 <a href="${url(d)}/tree/${src.sha}#readme">${d.repo} ↗</a>
 <a href="${url(d)}/blob/${src.sha}/${src.file}">${measured(d) ? "Timing data" : "Reviewed code"} · ${src.sha.slice(0, 7)} ↗</a></aside></div>
 <a class="next" href="#demo/${next.repo}">Next demonstration &nbsp; <b>${next.title} →</b></a></article>`;
	const controls = d.controls.map((_, j) => el(`c${j}`) as HTMLInputElement | HTMLSelectElement);
	function calculate() {
		const [a, b] = controls.map((c, j) => {
			const unit = d.controls[j][4] || "";
			if (c instanceof HTMLInputElement) {
				const formatted =
					unit === " $"
						? `$${c.value}`
						: unit.startsWith(" tenths")
							? (Number(c.value) / 10).toFixed(1) + (unit.includes("minute") ? " min" : "")
							: c.value + unit;
				el(`o${j}`).textContent = formatted;
				c.setAttribute("aria-valuetext", formatted);
			}
			return Number(c.value);
		});
		const result = d.run(a, b);
		el("compare").textContent =
			a === d.compare[1] && b === d.compare[2] ? "Restore initial settings" : d.compare[0];
		el("metrics").innerHTML = result.metrics
			.map(([key, v]) => `<div>${key}<strong>${v}</strong></div>`)
			.join("");
		el("cue").innerHTML = cue(d.repo, result.metrics, a, b);
		el("graph").innerHTML = chart(result);
		el("insight").textContent = result.insight;
	}
	controls.forEach((c) => {
		c.oninput = calculate;
	});
	const reset = () => {
		controls.forEach((c, j) => {
			c.value = String(d.controls[j][3]);
		});
		calculate();
	};
	el("compare").onclick = () => {
		if (controls.every((c, j) => Number(c.value) === d.compare[j + 1])) return reset();
		controls[0].value = String(d.compare[1]);
		controls[1].value = String(d.compare[2]);
		calculate();
	};
	el("reset").onclick = reset;
	reset();
}
function about() {
	document.title = "About — OptDemos";
	root.innerHTML = `<article class="context about"><a class="back" href="#demonstrations">← All demonstrations</a>
 <h1>About OptDemos</h1><p>Optimization asks how to make the best choice within limits. A transit agency has a finite supply of electricity. A research team has a finite amount of computing time. What happens when they change what counts as “best”?</p>
 <h2>A guide for science and engineering writers</h2><p>Each interactive demonstration pairs a research question with a comparison you can run. Change a setting, read the chart and try the suggested alternative. Below it you’ll find the researchers’ approach, the limits of the comparison and a question to take into an interview.</p>
 <h2>What you can cite</h2><p>The <a href="#demo/fomtools_experiments">FOMTools benchmark</a> uses recorded timings and labels projections separately. The other demonstrations use invented data to explain methods. The scenarios and their results belong to this guide. For claims about the original work, follow the primary sources on each page.</p>
 <p>This independent guide covers all 18 public, non-fork repositories in the <a href="https://github.com/stellatogrp">Stellato Group collection</a> reviewed on December 15, 2026. Projects with recent activity and connections to other research appear first.</p>
 <p>The opening animation illustrates a search for a low point. Each line connects positions with equal cost. The steps get smaller as the search approaches the best fit.</p>
 <h2>Keeping up with the research</h2><p>A weekly check flags changes on GitHub. The examples stay tied to reviewed revisions until someone checks the math, data and explanations and publishes an update.</p>
 <a href="https://github.com/pu-shd/optdemos">Site code and update process ↗</a></article>`;
}
function navigate() {
	const hash = location.hash;
	const demo = demos.find((d) => hash === `#demo/${d.repo}`);
	document.title = "OptDemos — The science of better decisions";
	if (demo) detail(demo);
	else if (hash === "#about") about();
	else if (hash === "#main") {
		if (!root.children.length) home();
	} else if (!el("cards")) home();
	root.focus({ preventScroll: true });
	if (hash === "#demonstrations" || hash === "#experiments") el("demonstrations").scrollIntoView();
	else window.scrollTo(0, 0);
}
window.addEventListener("hashchange", navigate);
navigate();
