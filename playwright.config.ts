import { defineConfig } from "@playwright/test";
export default defineConfig({
	testDir: "tests",
	testMatch: "*.spec.ts",
	workers: 2,
	use: { baseURL: "http://127.0.0.1:4173/", reducedMotion: "reduce" },
	projects: [
		{ name: "desktop", use: { browserName: "chromium", viewport: { width: 1440, height: 1020 } } },
		{
			name: "mobile",
			use: { browserName: "webkit", viewport: { width: 390, height: 844 }, hasTouch: true },
		},
	],
	webServer: {
		command: "npx vite preview --host 127.0.0.1 --strictPort",
		url: "http://127.0.0.1:4173/",
	},
});
