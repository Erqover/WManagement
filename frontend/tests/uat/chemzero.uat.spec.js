import { test, expect } from '@playwright/test';

test.describe('Testy Akceptacyjne UAT — ChemZero (US-01, US-03, US-05)', () => {
    // Czyszczenie testowego SLOT 03 przed każdym scenariuszem
    test.beforeEach(async ({ request }) => {
        await request.delete('http://localhost:5000/api/saves/3').catch(() => { });
    });

    test('US-01: Zarządzanie czasem — licznik dnia oraz odliczanie czasu zmiany w górę (6:00 -> 12:00)', async ({ page }) => {
        // GIVEN: Rozpoczyna się nowy dzień pracy (wybór czystego SLOT 03)
        await page.clock.install();
        await page.goto('/');
        await page.getByRole('button', { name: 'GRAJ' }).click();
        await page.locator('.slot-main-btn').nth(2).click();

        const clockHud = page.locator('.hud-clock');
        await expect(clockHud).toContainText('DAY 01');
        const initialClockText = await clockHud.innerText();

        // WHEN: Gracz uruchamia zmianę przyciskiem "NASTĘPNA DOSTAWA" i trwa właściwa rozgrywka
        await page.locator('.desk-btn-next').click();
        await expect(page.locator('.briefing-note')).toBeHidden({ timeout: 3000 });

        // Symulacja upływu czasu gry
        await page.clock.fastForward(15000);

        // THEN: Zegar w rogu ekranu wyświetla numer dnia oraz czas poszedł w górę względem startu
        await expect(clockHud).toContainText('DAY 01');
        const updatedClockText = await clockHud.innerText();
        expect(updatedClockText).not.toBe(initialClockText);
    });

    test('US-03: Podejmowanie decyzji — stemple PRZYJMIJ / ODRZUĆ i ładowanie kolejnej dostawy', async ({ page }) => {
        // GIVEN: Gracz rozpoczął zmianę i zweryfikował manifest #903-CH (brak podpisu + przeterminowana data)
        await page.goto('/');
        await page.getByRole('button', { name: 'GRAJ' }).click();
        await page.locator('.slot-main-btn').nth(2).click();

        const nextDeliveryBtn = page.locator('.desk-btn-next');
        await nextDeliveryBtn.click();

        const manifestDoc = page.locator('.manifest-document');
        await expect(manifestDoc).toContainText('DELIVERY MANIFEST #903-CH');
        await expect(nextDeliveryBtn).toBeDisabled();

        // WHEN: Gracz używa stempla "ODRZUĆ" na dokumencie
        await page.locator('.stamp-reject').dragTo(manifestDoc);

        // THEN: Decyzja i premia (+50 $) zapisują się w stanie gry, a po kliknięciu ładuje się nowa dostawa
        await expect(page.locator('.manifest-stamp-placed')).toContainText('ODRZUCONO');
        await expect(page.locator('.hud-feedback.success')).toContainText('DECYZJA POPRAWNA (+50 $)');
        await expect(page.locator('.hud-date')).toContainText('SALDO: 50 $');
        await expect(nextDeliveryBtn).toBeEnabled();

        // Pobranie kolejnej dostawy (#904-CH) i podbicie stemplem "PRZYJMIJ"
        await nextDeliveryBtn.click();
        await expect(manifestDoc).toContainText('DELIVERY MANIFEST #904-CH');

        await page.locator('.stamp-accept').dragTo(manifestDoc);
        await expect(page.locator('.manifest-stamp-placed')).toContainText('PRZYJĘTO');
        await expect(page.locator('.hud-date')).toContainText('SALDO: 100 $');
    });

    test('US-05: Otrzymywanie informacji zwrotnej — Raport Końcowy po zakończeniu zmiany', async ({ page }) => {
        // GIVEN: Gracz odbywa zmianę — 1 poprawna decyzja (+50) oraz 1 błędna (-30)
        await page.clock.install();
        await page.goto('/');
        await page.getByRole('button', { name: 'GRAJ' }).click();
        await page.locator('.slot-main-btn').nth(2).click();

        const nextDeliveryBtn = page.locator('.desk-btn-next');
        const manifestDoc = page.locator('.manifest-document');

        // 1. dostawa (#903-CH — wadliwa): poprawnie odrzucamy (+50)
        await nextDeliveryBtn.click();
        await page.locator('.stamp-reject').dragTo(manifestDoc);

        // 2. dostawa (#904-CH — prawidłowa): celowo odrzucamy dla przetestowania potrącenia (-30)
        await nextDeliveryBtn.click();
        await page.locator('.stamp-reject').dragTo(manifestDoc);

        // WHEN: Czas zmiany dobiega końca (12:00)
        await page.clock.fastForward(300000);

        // THEN: Wyświetla się Raport Końcowy z płacą bazową (100), premią (50), kosztami (30) i saldem (120)
        const summaryPanel = page.locator('.summary-panel');
        await expect(summaryPanel).toBeVisible({ timeout: 5000 });
        await expect(summaryPanel.locator('.summary-title')).toContainText('RAPORT KONCA ZMIANY');
        await expect(summaryPanel).toContainText('Wynagrodzenie podstawowe');
        await expect(summaryPanel).toContainText('Poprawne decyzje (1)');
        await expect(summaryPanel).toContainText('Błędne decyzje (1)');
        await expect(summaryPanel.locator('.val-balance')).toHaveText('120');

        // Przejście do Dnia 2 i weryfikacja przeniesionego salda (120 $)
        await page.locator('.summary-next-btn').click();
        await expect(page.locator('.hud-clock')).toContainText('DAY 02');
        await expect(page.locator('.hud-date')).toContainText('SALDO: 120 $');
    });
});