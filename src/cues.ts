import type { Repo } from "./models.ts";

// Complement the curves with a physical view of the current settings.
export function cue(repo: Repo, metrics: [string, number | string][], a: number, b: number) {
	const values = metrics.map((m) => Number.parseFloat(String(m[1])));
	const picture = (label: string, body: string) =>
		`<svg class="cue" viewBox="0 0 300 82" role="img" aria-label="${label}">${body}</svg>`;
	switch (repo) {
		case "fomtools":
			return picture(
				"Two illuminated panels. The dashed lines mark the targets of 90 and 30.",
				[0, 1]
					.map((i) => {
						const x = i * 148 + 8,
							level = Math.min(1, values[i] / 135);
						return `<rect x="${x}" y="6" width="136" height="50" rx="6" fill="#ffeb90" opacity="${level}"/>
 <rect x="${x}" y="39" width="136" height="17" rx="4" fill="#072921"/>
 <rect x="${x + 3}" y="43" width="${130 * level}" height="9" rx="3" fill="#e6ff98"/>
 <path stroke="white" stroke-width="2" stroke-dasharray="4 2" d="M${x + 3 + (130 * (i === 0 ? 90 : 30)) / 135} 35v25"/>
 <text x="${x + 68}" y="76">${i === 0 ? "Target 90" : "Target 30"}</text>`;
					})
					.join(""),
			);
		case "rand_nla_fom":
			return picture(
				"Number of random checks with each rule",
				values
					.slice(0, 2)
					.map(
						(v, i) =>
							`<text x="30" y="${26 + 36 * i}">${i ? "Strict" : "Yours"}</text><rect x="63" y="${14 + 36 * i}" rx="4" width="${(230 * v) / Math.max(values[0], values[1])}" height="16" fill="${i ? "#9ec8bc" : "#d7ff77"}"/>`,
					)
					.join(""),
			);
		case "dro_pep":
			return picture(
				"Maximum hard jobs in a batch of 100",
				`${Array.from({ length: 100 }, (_, i) => `<circle cx="${17 + (i % 20) * 14}" cy="${8 + Math.floor(i / 20) * 12}" r="4" fill="${i < a + 10 ? "#d7ff77" : "#5b887b"}"/>`).join("")}<text x="150" y="79">Up to ${a + 10} hard jobs in 100</text>`,
			);
		case "cvxro":
			return picture(
				"Meals served, unfilled promises and reserve",
				`${Array.from({ length: 100 }, (_, i) => `<rect x="${12 + (i % 20) * 14}" y="${6 + Math.floor(i / 20) * 12}" width="10" height="9" rx="2" fill="${i < values[1] ? "#d7ff77" : i < values[0] ? "#ffa174" : "#537e71"}"/>`).join("")}<text x="150" y="79">Green served · Orange unfilled</text>`,
			);
		case "l2ws": {
			const goal = 150 + values[1] * 6.8,
				pred = 150 + values[0] * 6.8;
			return picture(
				"Drone prediction relative to the landing pad",
				`<path d="M8 56H292M150 46v16" stroke="#8ad1b8" />
 <path d="M${goal - 13} 54h26" stroke="#d7ff77" stroke-width="6"/>
 <path d="M${pred} 34V51" stroke="white" stroke-dasharray="2 3"/>
 <g transform="translate(${pred} 24)" stroke="white" stroke-width="3" stroke-linecap="round"><path d="M-12 0h24m-24 0v-6m24 6v-6m-19 0h-10m24 0h10"/><rect x="-5" y="-3" width="10" height="8" rx="2" fill="white"/></g>
 <text x="150" y="79">First guess · Green landing pad</text>`,
			);
		}
		case "fomtools_experiments":
			return picture(
				"Seconds saved across all runs",
				`<text x="150" y="37" style="font-size:26px;fill:#d7ff77">${(values[0] - values[1]).toFixed(1)} s saved</text><text x="150" y="62">Across ${b},000 runs</text>`,
			);
		default:
			return "";
	}
}
