const seq = (n: number, fn: (i: number) => string) =>
	Array.from({ length: n }, (_, i) => fn(i)).join("");
const pt = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)} `;
const dot = (x: number, y: number, r: number, fill: string, more = "") =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const path = (d: string, extra = "") => `<path d="M${d}" ${extra}/>`;
export const arrow =
	'<svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>';
export const replay =
	'<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 9a7 7 0 1 1 1 5M3 3v6h6"/></svg>';

// Draw level sets in a warped coordinate system. Contract both axes with
// alternating overshoot on the steeper axis for the illustrative hero.
export function landscape() {
	const coord = (x: number, y: number) =>
		pt(420 + x + 0.36 * y, 145 - 0.41 * x + y + 24 * Math.sin(x / 83));
	const rings = seq(41, (i) => {
		const r = 18 + i * 13;
		const d = seq(150, (j) => {
			const t = (j * Math.PI) / 75;
			return coord(r * Math.cos(t), 0.48 * r * Math.sin(t));
		});
		return path(
			`${d}Z`,
			`stroke="${i % 5 === 0 ? "#8fffd8" : "#51d4ac"}" opacity="${0.78 - i * 0.013}" stroke-width="${i % 5 === 0 ? 1.45 : 1}"`,
		);
	});
	const steps = Array.from({ length: 12 }, (_, i) => coord(-305 * 0.75 ** i, -105 * (-0.69) ** i));
	const route = steps.join("") + coord(0, 0);
	return `<svg viewBox="0 0 630 390" class="field" role="img" aria-label="A series of corrections zigzags down contour lines toward the lowest point.">
 <defs>
 <radialGradient id="pool"><stop stop-color="#239d70"/><stop offset=".5" stop-color="#087058" stop-opacity=".55"/><stop offset="1" stop-color="#003f33" stop-opacity="0"/></radialGradient>
 <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="white" opacity=".23"/></pattern>
 </defs>
 <ellipse cx="420" cy="145" rx="370" ry="230" fill="url(#pool)" transform="rotate(-23 420 145)"/>
 <rect x="-100" y="-70" width="900" height="560" fill="url(#dots)"/>
 <g fill="none">${rings}</g>
 <g class="trace">${path(route, 'fill="none" stroke="#dbff73" stroke-width="3" stroke-linejoin="round" pathLength="1"')}
 ${steps
		.map((p, i) => {
			const [x, y] = p.split(",").map(Number);
			return dot(
				x,
				y,
				i === 0 ? 7 : 4.4,
				i === 0 ? "#fff" : "#ddff73",
				`stroke="#153b30" stroke-width="1.6" style="--i:${i}"`,
			);
		})
		.join("")}</g>
 ${dot(420, 145, 21, "#d9ff7733")}${dot(420, 145, 11, "#dbff73", 'stroke="#173931" stroke-width="2"')}${dot(420, 145, 4, "#0c4339")}
 <g class="maplabel" fill="#fff"><text x="76" y="152" text-anchor="middle">Start</text><text x="446" y="139">Best fit</text></g></svg>`;
}

const palettes = [
	["#d5f3e6", "#007858", "#83dbb3"],
	["#dfE5ff", "#354acc", "#a6b4fc"],
	["#ffdfca", "#db4b1f", "#ffa279"],
	["#ebe2fc", "#7945ba", "#cca5fc"],
	["#f9edbf", "#a8610a", "#ffc855"],
	["#d3eef9", "#0068a8", "#89cfee"],
];
export function artwork(i: number) {
	const [bg, ink, mid] = palettes[(i + Math.floor(i / 6) * 2) % 6];
	let body = "";
	const mesh = (fn: (x: number, y: number) => string, n: number) =>
		seq(
			n + 1,
			(j) => path(seq(n + 1, (k) => fn(k / n, j / n))) + path(seq(n + 1, (k) => fn(j / n, k / n))),
		);
	switch (i) {
		case 0:
		case 7:
		case 15: {
			const point = (x: number, y: number) => {
				const u = x - 0.5,
					v = y - 0.5;
				const z =
					i === 0
						? 50 * Math.sin(5 * u + 0.4) * Math.cos(4 * v + 0.4)
						: i === 7
							? 26 * Math.cos(u * 7) * Math.sin(v * 6)
							: 110 * (u * u + v * v);
				return pt(200 + 140 * u - 108 * v, 96 + 41 * u + 55 * v - z);
			};
			body =
				seq(27, (j) =>
					path(
						seq(45, (k) => point(k / 44, j / 27)) +
							seq(45, (k) => point(1 - k / 44, (j + 1) / 27)) +
							"Z",
						`fill="${j < 12 ? mid : bg}"`,
					),
				) + mesh(point, 27);
			break;
		}
		case 1:
		case 6:
		case 13: {
			let seed = 18;
			const random = () => {
				seed = (seed * 16807) % 2147483647;
				return seed / 2147483647;
			};
			body =
				seq(3, (j) => {
					const x = 142 + j * 58,
						y = [116, 64, 116][j];
					return seq(155, () => {
						const r = random() ** 0.6 * 55,
							t = random() * 6.28;
						return dot(
							x + r * Math.cos(t) * 1.17,
							y + r * Math.sin(t) * 0.87,
							random() * 2.15 + 0.65,
							j === 1 ? ink : j === 0 ? "#7189f6" : mid,
							'stroke="none"',
						);
					});
				}) +
				path("142 116 200 64 258 116Z", 'stroke-width="1.6" stroke-dasharray="4 4"') +
				seq(3, (j) =>
					dot(142 + j * 58, [116, 64, 116][j], 6, ink, 'stroke="white" stroke-width="2"'),
				);
			break;
		}
		case 2:
		case 9:
		case 12: {
			body = seq(3, (k) =>
				seq(12, (j) => {
					const y = 65 + 36 * k + j * 2;
					return path(
						`76 ${y} C155 ${y} 156 ${y - 48} 230 ${y - 28} S300 ${y - 35} ${330 - k * 32} ${y - 46}`,
						`stroke="${[ink, "#ed7643", mid][k]}" stroke-width="1.35" transform="translate(${j * 0.7} 0)"`,
					);
				}),
			);
			break;
		}
		case 3:
		case 8:
		case 14:
			body = seq(16, (j) =>
				path(
					seq(130, (k) =>
						pt(
							66 + k * 2,
							145 - j * 2 - (49 + j * 2.6) * Math.exp(-(((k - 34 - j * 4) / 21) ** 2)),
						),
					),
					`fill="${mid}" fill-opacity=".18"`,
				),
			);
			break;
		case 4:
		case 11:
		case 16:
			body = seq(
				24,
				(j) =>
					`<ellipse cx="200" cy="91" rx="108" ry="${24 + j}" transform="rotate(${-48 + j * 3} 200 91)" fill="${mid}" fill-opacity=".09"/>`,
			);
			break;
		default:
			body = seq(17, (j) =>
				path(
					seq(81, (k) =>
						pt(75 + 3.15 * k, 94 + Math.sin(k / 12 + j * 0.23) * (68 - k * 0.78) + j * 1.3),
					),
					'stroke-width="1.45"',
				),
			);
	}
	return `<svg viewBox="0 0 400 184" aria-hidden="true" style="background:${bg}" fill="none" stroke="${ink}" stroke-width="1.15">${body}</svg>`;
}
