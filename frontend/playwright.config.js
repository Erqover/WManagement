import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests/uat',
    timeout: 30000,
    use: {
        baseURL: 'http://localhost:5173',
        headless: false, // false pozwala nagrać/pokazać na żywo klikanie w przeglądarce
        viewport: { width: 1280, height: 800 },
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: 'npm run dev',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
    },
});