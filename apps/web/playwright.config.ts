import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

// W środowisku z proxy wyjściowym (np. chmurowa sesja) przeglądarka też musi przez nie przejść.
const proxyServer = process.env.HTTPS_PROXY ?? process.env.https_proxy;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    ...(proxyServer ? { proxy: { server: proxyServer, bypass: "localhost,127.0.0.1" } } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Testujemy build produkcyjny (wymaga wcześniejszego `pnpm build`).
    command: `pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/pl`,
    // Zawsze świeży serwer: unika testowania nieaktualnego buildu.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
