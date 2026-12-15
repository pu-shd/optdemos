// Select numeric fields only. Stop on schema changes instead of relabelling measurements.
export function parseTimings(text) {
	const [header, ...rows] = text.trim().split(/\r?\n/);
	if (
		!header.startsWith("experiment,variant,iterations,numpy_us,translated_us,optimized_us,") ||
		rows.length !== 8
	)
		throw Error("Review new timing format");
	const columns = header.split(",");
	if (
		columns[8] !== "speedup_total" ||
		columns[13] !== "reps" ||
		columns[18] !== "speedup_total_min" ||
		columns[19] !== "speedup_total_max"
	)
		throw Error("Review speedup columns");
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
		const low = Number(parts[18]),
			median = Number(parts[8]),
			high = Number(parts[19]);
		if (!(0 < low && low <= median && median <= high && Number.isFinite(high)))
			throw Error("Invalid speedup range");
		return { key, times, low, median, high };
	});
}
