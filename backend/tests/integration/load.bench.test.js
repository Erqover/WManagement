import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import express from 'express';
import cors from 'cors';
import savesRoutes from '../../src/routes/saves.routes.js';
import daysRoutes from '../../src/routes/days.routes.js';

// Budujemy izolowaną instancję aplikacji Express integrującą oba moduły tras i pliki danych
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/saves', savesRoutes);
app.use('/api/days', daysRoutes);

describe('Testy komponentowe (integracyjne): Express API + System plików JSON', () => {
    afterAll(async () => {
        // Sprzątanie testowego slotu nr 3 po zakończeniu testów integracyjnych
        await request(app).delete('/api/saves/3');
    });

    it('GET /api/days/1 integruje days.json z rules.json i zwraca aktywne zasady dnia', async () => {
        const res = await request(app).get('/api/days/1');

        expect(res.status).toBe(200);
        expect(res.body.day).toBe(1);
        expect(res.body.hasBriefing).toBe(true);
        expect(Array.isArray(res.body.rules)).toBe(true);
        expect(res.body.rules.length).toBeGreaterThan(0);

        // Weryfikacja zmapowania ID zasady z days.json na pełny obiekt z rules.json
        expect(res.body.rules[0]).toHaveProperty('id');
        expect(res.body.rules[0]).toHaveProperty('label');
    });

    it('GET /api/days/3 poprawnie dziedziczy zasady z poprzedniego zdefiniowanego dnia', async () => {
        const res = await request(app).get('/api/days/3');

        expect(res.status).toBe(200);
        expect(res.body.day).toBe(3);
        expect(res.body.hasBriefing).toBe(false);
        expect(res.body.title).toBe('DZIEŃ 3');
        expect(res.body.briefing).toContain('Brak nowych wytycznych');
        expect(res.body.rules.length).toBeGreaterThan(0);
    });

    it('Integracja zapisu i odczytu stanu gry: POST /api/saves/new -> GET /api/saves -> DELETE', async () => {
        const payload = {
            slot_id: 3,
            save_data: {
                day: 4,
                money: 350,
                unlocked_tools: ['UV_SCANNER'],
            },
        };

        // 1. Zapis nowego stanu przez moduł saves.routes
        const createRes = await request(app)
            .post('/api/saves/new')
            .send(payload);

        expect([200, 201]).toContain(createRes.status);
        expect(createRes.body.slot_id).toBe(3);
        expect(createRes.body.save_data.money).toBe(350);

        // 2. Odczyt listy zapisów i weryfikacja spójności danych oraz sumy kontrolnej
        const listRes = await request(app).get('/api/saves');
        expect(listRes.status).toBe(200);

        const savedSlot = listRes.body.find((s) => s.slot_id === 3);
        expect(savedSlot).toBeDefined();
        expect(savedSlot.save_data.day).toBe(4);
        expect(savedSlot.save_data.money).toBe(350);
        expect(savedSlot.is_valid).not.toBe(false);

        // 3. Usunięcie testowego slotu
        const deleteRes = await request(app).delete('/api/saves/3');
        expect(deleteRes.status).toBe(200);
    });
});