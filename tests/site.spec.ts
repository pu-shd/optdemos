import { test, expect } from "@playwright/test";
import sources from "../src/sources.json" with { type: "json" };
test("Search and categories preserve the selection on return", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("link", { name: /Find the perfect mix/ })).toBeVisible();
	await expect(page.locator(".card")).toHaveCount(18);
	await page.getByRole("button", { name: "Replay" }).click();
	await page.getByRole("link", { name: "Explore experiments" }).click();
	await page.getByRole("button", { name: "Learning" }).click();
	await page.getByRole("searchbox").fill("drone");
	await expect(page.locator(".card")).toHaveCount(1);
	await page.locator(".card").click();
	await page.getByRole("link", { name: "All experiments" }).click();
	await expect(page.locator(".card")).toHaveCount(1);
	await page.getByRole("searchbox").fill("<script>");
	await page.getByText("Clear filters").click();
	await expect(page.locator(".card")).toHaveCount(18);
	await page.getByRole("link", { name: "About" }).click();
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("About OptDemos");
});
for (const [repo, { sha, file }] of Object.entries(sources)) {
	test(`${repo} responds to controls and resets`, async ({ page }) => {
		const errors: string[] = [];
		page.on("pageerror", (err) => errors.push(err.message));
		await page.goto(`/#demo/${repo}`);
		await expect(page.getByRole("link", { name: /Reviewed/ })).toHaveAttribute(
			"href",
			`https://github.com/stellatogrp/${repo}/blob/${sha}/${file}`,
		);
		const output = page.locator("#metrics");
		const before = await output.innerText();
		const c = page.locator("#c0");
		if (await page.getByRole("combobox").count()) await c.selectOption("0");
		else await c.press("End");
		await page.locator("#c1").press("Home");
		expect(await output.innerText()).not.toBe(before);
		await page.getByRole("button", { name: "Reset" }).click();
		expect(await output.innerText()).toBe(before);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
		).toBe(true);
		expect(errors).toEqual([]);
	});
}

test("Kitchen capacity is counted in meals, never seconds", async ({ page }) => {
	// The shared chart originally used benchmark time units for every bar.
	await page.goto("/#demo/cvxro");
	await expect(page.locator(".bar").first()).toContainText("100 meals", { timeout: 1500 });
});
