import { test, expect } from "@playwright/test";
import sources from "../src/sources.json" with { type: "json" };
test("Search and categories preserve the selection on return", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("link", { name: /Trace the sources/ })).toBeVisible();
	await expect(page.locator(".card")).toHaveCount(18);
	await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
		"The science of better decisions",
	);
	await expect(page.getByText("18 interactive demonstrations", { exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Replay" }).click();
	await page.getByRole("link", { name: "Explore demonstrations" }).click();
	await page.getByRole("button", { name: "Learning" }).click();
	await page.getByRole("searchbox").fill("drone");
	await expect(page.locator(".card")).toHaveCount(1);
	await page.locator(".card").click();
	await page.getByRole("link", { name: "All demonstrations" }).click();
	await expect(page.locator(".card")).toHaveCount(1);
	await page.getByRole("searchbox").fill("<script>");
	await page.getByText("Clear filters").click();
	await expect(page.locator(".card")).toHaveCount(18);
	await page.getByRole("link", { name: "About", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("About OptDemos");
});
for (const [repo, { sha, file }] of Object.entries(sources)) {
	test(`${repo} responds to controls and resets`, async ({ page }) => {
		const errors: string[] = [];
		page.on("pageerror", (err) => errors.push(err.message));
		await page.goto(`/#demo/${repo}`);
		await expect(page.getByRole("link", { name: /Reviewed code|Timing data/ })).toHaveAttribute(
			"href",
			`https://github.com/stellatogrp/${repo}/blob/${sha}/${file}`,
		);
		const output = page.locator("#metrics");
		const before = await output.innerText();
		await expect(page.locator(".sources p")).toHaveText(/\?$/);
		await expect(page.getByRole("heading", { name: "What the researchers study" })).toBeVisible();
		await expect(page.locator("aside a").nth(0)).toBeVisible();
		await page.locator("#compare").click();
		expect(await output.innerText()).not.toBe(before);
		await page.getByRole("button", { name: "Restore initial settings" }).click();
		expect(await output.innerText()).toBe(before);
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

test("Bus capacity is counted in trips, never seconds", async ({ page }) => {
	// The shared chart originally used benchmark time units for every bar.
	await page.goto("/#demo/cvxro");
	await expect(page.locator(".bar").first()).toContainText("100 trips", { timeout: 1500 });
});
