// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    getGameDateObj,
    formatDate,
    getManifestByIndex,
    validateManifest,
    calculateShiftSummary,
} from '../../src/utils/gameLogic.js';
import { calculateClockState, formatClockTime } from '../../src/utils/clockLogic.js';
import { mapSavesToSlots, getSlotDisplayState } from '../../src/utils/savesLogic.js';

describe('Testy jednostkowe: Logika biznesowa ChemZero (gameLogic)', () => {
    describe('1. Kalendarz gry (getGameDateObj & formatDate)', () => {
        it('zwraca datę startową 12.11.2026 dla Dnia 1', () => {
            const date = getGameDateObj(1);
            expect(formatDate(date)).toBe('12.11.2026');
        });

        it('poprawnie przesuwa datę o kolejne dni (Dzień 5 -> 16.11.2026)', () => {
            const date = getGameDateObj(5);
            expect(formatDate(date)).toBe('16.11.2026');
        });

        it('formatuje jednocyfrowe dni i miesiące z zerem wiodącym', () => {
            const sampleDate = new Date(2026, 0, 5); // 5 stycznia 2026
            expect(formatDate(sampleDate)).toBe('05.01.2026');
        });
    });

    describe('2. Walidator manifestów dostaw (validateManifest)', () => {
        const currentGameDate = new Date(2026, 10, 12); // 12.11.2026

        it('akceptuje całkowicie poprawny manifest (isValid: true, pusta lista błędów)', () => {
            const validManifest = {
                declaredQty: 20,
                actualQty: 20,
                expDate: new Date(2027, 0, 1),
                hasSignature: true,
            };

            const result = validateManifest(validManifest, currentGameDate);
            expect(result.isValid).toBe(true);
            expect(result.errors).toEqual([]);
        });

        it('wykrywa przeterminowany towar (expDate < currentGameDate)', () => {
            const expiredManifest = {
                declaredQty: 10,
                actualQty: 10,
                expDate: new Date(2026, 10, 11), // dzień przed aktualną datą gry
                hasSignature: true,
            };

            const result = validateManifest(expiredManifest, currentGameDate);
            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('PRZETERMINOWANY TOWAR');
        });

        it('wykrywa rozbieżność ilościową między manifestem a rampą', () => {
            const wrongQtyManifest = {
                declaredQty: 15,
                actualQty: 12,
                expDate: new Date(2027, 5, 1),
                hasSignature: true,
            };

            const result = validateManifest(wrongQtyManifest, currentGameDate);
            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('NIEZGODNA ILOŚĆ (12/15)');
        });

        it('wykrywa brak podpisu kierowcy', () => {
            const unsignedManifest = {
                declaredQty: 40,
                actualQty: 40,
                expDate: new Date(2027, 5, 1),
                hasSignature: false,
            };

            const result = validateManifest(unsignedManifest, currentGameDate);
            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('BRAK PODPISU');
        });

        it('kumuluje wszystkie błędy, gdy manifest ma kilka naruszeń naraz', () => {
            const brokenManifest = {
                declaredQty: 30,
                actualQty: 25,
                expDate: new Date(2025, 1, 1),
                hasSignature: false,
            };

            const result = validateManifest(brokenManifest, currentGameDate);
            expect(result.isValid).toBe(false);
            expect(result.errors).toHaveLength(3);
            expect(result.errors).toEqual([
                'PRZETERMINOWANY TOWAR',
                'NIEZGODNA ILOŚĆ (25/30)',
                'BRAK PODPISU',
            ]);
        });
    });

    describe('3. Generator manifestów (getManifestByIndex)', () => {
        it('nadaje kolejne numery manifestów od #903-CH i zapętla szablony cyklicznie', () => {
            const first = getManifestByIndex(0);
            const fifth = getManifestByIndex(4);

            expect(first.id).toBe('#903-CH');
            expect(fifth.id).toBe('#907-CH');
            expect(fifth.carrier).toBe(first.carrier);
        });
    });

    describe('4. Kalkulator raportu końcowego (calculateShiftSummary)', () => {
        it('nalicza premię 150 za bezbłędną zmianę (0 błędów i min. 1 poprawna decyzja)', () => {
            const result = calculateShiftSummary(2, 0);

            expect(result.baseSalary).toBe(100);
            expect(result.sumCorrectDecisions).toBe(100); // 2 * 50
            expect(result.sumIncorrectDecisions).toBe(0);
            expect(result.bonus).toBe(150);
            expect(result.sumEarned).toBe(350); // 100 + 100 + 150
            expect(result.sum).toBe(350);
        });

        it('nie nalicza premii (bonus = 0), gdy pojawiła się choć jedna błędna decyzja', () => {
            const result = calculateShiftSummary(3, 1);

            expect(result.baseSalary).toBe(100);
            expect(result.sumCorrectDecisions).toBe(150); // 3 * 50
            expect(result.sumIncorrectDecisions).toBe(30); // 1 * 30
            expect(result.bonus).toBe(0);
            expect(result.sumEarned).toBe(250); // 100 + 150 + 0
            expect(result.sum).toBe(220); // 250 - 30
        });

        it('poprawnie obsługuje dzień bez żadnych decyzji (0 poprawnych, 0 błędnych -> bonus = 0)', () => {
            const result = calculateShiftSummary(0, 0);

            expect(result.bonus).toBe(0);
            expect(result.sumEarned).toBe(100);
            expect(result.sum).toBe(100);
        });
    });
    describe('5. Zegar zmiany (calculateClockState & formatClockTime)', () => {
        it('rozpoczyna zmianę o 06:00 AM przy zerowym czasie', () => {
            const state = calculateClockState(0, 30000);
            expect(state).toEqual({ timeMinutes: 360, isEnded: false });
            expect(formatClockTime(state.timeMinutes)).toBe('TIME: 06:00 AM');
        });

        it('w połowie czasu rzeczywistego (15s z 30s) wskazuje 09:00 AM', () => {
            const state = calculateClockState(15000, 30000);
            expect(state).toEqual({ timeMinutes: 540, isEnded: false });
            expect(formatClockTime(state.timeMinutes)).toBe('TIME: 09:00 AM');
        });

        it('kończy zmianę o 12:00 po osiągnięciu czasu trwania', () => {
            const state = calculateClockState(30000, 30000);
            expect(state).toEqual({ timeMinutes: 720, isEnded: true });
            expect(formatClockTime(state.timeMinutes)).toBe('TIME: 12:00 AM');
        });
    });

    describe('6. Mapowanie i walidacja stanu slotów zapisu (mapSavesToSlots & getSlotDisplayState)', () => {
        it('mapuje tablicę zapisów z backendu na obiekt 3 slotów', () => {
            const apiResponse = [
                { slot_id: 2, save_data: { day: 3, money: 200 }, updated_at: '2026-12-10' },
            ];
            const mapped = mapSavesToSlots(apiResponse);

            expect(mapped[1]).toBeNull();
            expect(mapped[2].slot_id).toBe(2);
            expect(mapped[3]).toBeNull();
        });

        it('rozpoznaje pusty, poprawny oraz uszkodzony slot (błąd sumy kontrolnej)', () => {
            expect(getSlotDisplayState(null)).toEqual({
                hasData: false,
                isCorrupted: false,
                statusText: '[ PUSTY SLOT ]',
            });

            expect(
                getSlotDisplayState({
                    is_valid: true,
                    updated_at: '2026-12-10',
                    save_data: { day: 4, money: 350 },
                })
            ).toEqual({
                hasData: true,
                isCorrupted: false,
                statusText: 'DZIEŃ: 4 | SALDO: 350 $',
            });

            expect(
                getSlotDisplayState({
                    is_valid: false,
                    updated_at: '2026-12-10',
                    save_data: { day: 4, money: 99999 },
                })
            ).toEqual({
                hasData: true,
                isCorrupted: true,
                statusText: '[!] BŁĄD SUMY KONTROLNEJ — ZAPIS USZKODZONY',
            });
        });
    });
});