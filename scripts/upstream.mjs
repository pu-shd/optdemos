import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import sources from "../src/sources.json" with { type: "json" };

const query = `query($endCursor:String) {
 organization(login:"stellatogrp"){
 repositories(first:100,after:$endCursor,privacy:PUBLIC,isFork:false){
 nodes{name defaultBranchRef{target{oid}}}
 pageInfo{hasNextPage endCursor}
 }
 }
}`;

export function compare(repos, reviewed) {
	const pending = new Set(Object.keys(reviewed));
	const updates = [];
	for (const { name, defaultBranchRef } of repos) {
		if (!/^[\w.-]+$/.test(name)) throw Error("Unexpected repository name");
		const sha = defaultBranchRef?.target.oid;
		const repo = `https://github.com/stellatogrp/${name}`;
		if (!pending.delete(name)) updates.push(`New [${name}](${repo})`);
		else if (!sha) updates.push(`No default branch in [${name}](${repo})`);
		else if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("Unexpected revision");
		else if (sha !== reviewed[name].sha)
			updates.push(`Review [${name}](${repo}/compare/${reviewed[name].sha}...${sha})`);
	}
	for (const name of pending) updates.push(`Missing or no longer public and independent — ${name}`);
	return updates;
}

if (import.meta.main) {
	const data = execFileSync(
		"gh",
		["api", "graphql", "--paginate", "--slurp", "-f", `query=${query}`],
		{ encoding: "utf8" },
	);
	const repos = JSON.parse(data).flatMap((p) => p.data.organization.repositories.nodes);
	const updates = compare(repos, sources);
	const report = [
		`Checked ${repos.length} public non-fork repositories. ${updates.length} need review.`,
		...updates,
	].join("\n\n");
	console.log(report);
	if (process.env.GITHUB_STEP_SUMMARY)
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
	if (updates.length) process.exitCode = 1;
}
