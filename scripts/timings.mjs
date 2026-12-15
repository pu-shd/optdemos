// Select numeric fields only. Stop on schema changes instead of relabelling measurements.
export function parseTimings(text) {
	const [header, ...rows] = text.trim().split(/\r?\n/);
	if (
		!header.startsWith("experiment,variant,iterations,numpy_us,translated_us,optimized_us,") ||
		rows.length !== 8
	)
		throw Error("Review new timing format");
	const keys = [
		"lasso/fista",
		"lasso/ista",
		"network/ruiz",
		"network/ruiz_momentum",
		"network/unscaled",
		"network/unscaled_momentum",
		"rapdhg/R12",
		"rapdhg/R6",
	];
	return keys.map((key) => {
		const parts = rows.find((row) => row.startsWith(`${key.replace("/", ",")},`))?.split(",");
		const times = parts?.slice(3, 6).map(Number);
		if (
			parts?.[2] !== "200" ||
			parts[13] !== "3" ||
			times?.length !== 3 ||
			!times.every((x) => Number.isFinite(x) && x > 0)
		)
			throw Error(`Unexpected timing for ${key}`);
		return { key, times };
	});
}
