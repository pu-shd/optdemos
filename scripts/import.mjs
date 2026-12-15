import { writeFile } from "node:fs/promises";
import sources from "../src/sources.json" with { type: "json" };
import { parseTimings } from "./timings.mjs";
const { sha, file } = sources.fomtools_experiments;
if (!/^[a-f0-9]{40}$/.test(sha) || file !== "codegen_timings/timings.csv")
	throw Error("Invalid source");
const res = await fetch(
	`https://raw.githubusercontent.com/stellatogrp/fomtools_experiments/${sha}/${file}`,
);
if (!res.ok) throw Error(res.statusText);
const content = `${JSON.stringify(parseTimings(await res.text()), null, "\t")}\n`;
await writeFile("src/timings.json", content);
