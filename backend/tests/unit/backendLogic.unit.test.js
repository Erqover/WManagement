import { describe, it, expect } from 'vitest';
import { resolveDayConfig } from '../../src/utils/daysLogic.js';
import {
    verify_all_saves,
    get_verified_slot,
    create_new_save,
    delete_save,
} from '../../wasm/wasm_saves/wasm_saves.js';

describe('Testy jednostkowe Backendu: daysLogic oraz kryptografia zapisów (wasm_saves)', () => {
    describe('1. Rozwiązywanie konfiguracji dnia i dziedziczenie zasad (resolveDayConfig)', () => {
        const mockRules = [
            { id: 'R1', label: 'Sprawdź datę ważności' },
            { id: 'R2', label: 'Sprawdź podpis kierowcy' },
            { id: 'R3', label: 'Weryfikuj plombę' },
        ];

        const mockDays = [
            { day: 1, title: 'DZIEŃ 01 — START', briefing: 'Witamy na zmianie.', rulesId: ['R1', 'R2'] },
            { day: 4, title: 'DZIEŃ 04 — KONTROLA', briefing: 'Nowy wymóg plomb.', rulesId: ['R1', 'R2', 'R3', 'NIEISTNIEJACA'] },
        ];

        it('zwraca dedykowany briefing i zmapowane reguły dla zdefiniowanego dnia', () => {
            const result = resolveDayConfig(mockDays, mockRules, 1);

            expect(result.day).toBe(1);
            expect(result.hasBriefing).toBe(true);
            expect(result.title).toBe('DZIEŃ 01 — START');
            expect(result.rules).toHaveLength(2);
            expect(result.rules[0].label).toBe('Sprawdź datę ważności');
        });

        it('dziedziczy zasady z ostatniego wcześniejszego dnia, gdy brak wpisu dla danego dnia', () => {
            const result = resolveDayConfig(mockDays, mockRules, 3);

            expect(result.day).toBe(3);
            expect(result.hasBriefing).toBe(false);
            expect(result.title).toBe('DZIEŃ 3');
            expect(result.rules.map((r) => r.id)).toEqual(['R1', 'R2']);
        });

        it('odfiltrowuje nieistniejące identyfikatory reguł', () => {
            const result = resolveDayConfig(mockDays, mockRules, 4);
            expect(result.rules.map((r) => r.id)).toEqual(['R1', 'R2', 'R3']);
        });
    });

    describe('2. Weryfikacja sum kontrolnych i operacje na zapisach (wasm_saves)', () => {
        const SECRET = 'unit-test-secret-key';
        const INITIAL_SAVES_JSON = JSON.stringify([
            { slot_id: 1, save_data: {}, updated_at: null, checksum: null },
            { slot_id: 2, save_data: {}, updated_at: null, checksum: null },
            { slot_id: 3, save_data: {}, updated_at: null, checksum: null },
        ]);

        it('generuje poprawną sumę kontrolną przy tworzeniu zapisu i potwierdza jej autentyczność', () => {
            const { updated_saves_json, response } = create_new_save(
                INITIAL_SAVES_JSON,
                1,
                { day: 2, money: 300, unlocked_tools: ['SCANNER'] },
                '2026-12-10T12:00:00.000Z',
                SECRET
            );

            expect(response.slot_id).toBe(1);
            expect(response.is_valid).toBe(true);

            const verifiedList = verify_all_saves(updated_saves_json, SECRET);
            const slot1 = verifiedList.find((s) => s.slot_id === 1);
            expect(slot1.is_valid).toBe(true);
            expect(slot1.save_data.money).toBe(300);
        });

        it('wykrywa manipulację plikiem zapisu (zmiana salda unieważnia sumę kontrolną)', () => {
            const { updated_saves_json } = create_new_save(
                INITIAL_SAVES_JSON,
                1,
                { day: 1, money: 100, unlocked_tools: [] },
                '2026-12-10T12:00:00.000Z',
                SECRET
            );

            // Ręczna modyfikacja salda w strukturze JSON bez przeliczenia sumy kontrolnej
            const parsed = JSON.parse(updated_saves_json);
            parsed[0].save_data.money = 999999;
            const tamperedJson = JSON.stringify(parsed);

            const verifiedList = verify_all_saves(tamperedJson, SECRET);
            const slot1 = verifiedList.find((s) => s.slot_id === 1);

            expect(slot1.is_valid).toBe(false);
        });

        it('pobiera pojedynczy zweryfikowany slot i poprawnie resetuje go przy usuwaniu', () => {
            const { updated_saves_json } = create_new_save(
                INITIAL_SAVES_JSON,
                2,
                { day: 5, money: 450, unlocked_tools: [] },
                '2026-12-10T12:00:00.000Z',
                SECRET
            );

            const singleSlot = get_verified_slot(updated_saves_json, 2, SECRET);
            expect(singleSlot.slot_id).toBe(2);
            expect(singleSlot.is_valid).toBe(true);

            const afterDelete = delete_save(updated_saves_json, 2);
            const listAfterDelete = verify_all_saves(afterDelete.updated_saves_json, SECRET);
            const deletedSlot = listAfterDelete.find((s) => s.slot_id === 2);

            expect(deletedSlot.save_data).toEqual({
                day: 1,
                money: 0,
                unlocked_tools: [],
            });
            expect(deletedSlot.updated_at).toBeNull();
        });

        it('odrzuca próbę zapisu na nieistniejący slot (błąd 404)', () => {
            expect(() =>
                create_new_save(
                    INITIAL_SAVES_JSON,
                    99,
                    { day: 1, money: 0, unlocked_tools: [] },
                    '2026-12-10T12:00:00.000Z',
                    SECRET
                )
            ).toThrowError(expect.objectContaining({ status: 404 }));
        });
    });
});