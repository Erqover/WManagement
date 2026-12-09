// @vitest-environment jsdom

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import SaveSlots from '../../src/components/SaveSlots';

describe('Testy komponentowe: SaveSlots i obsługa profili zapisu', () => {
    beforeEach(() => {
        global.fetch = vi.fn((url, options) => {
            // Mock listy zapisów: Slot 1 aktywny, Slot 2 uszkodzony, Slot 3 pusty
            if (!options || options.method === undefined || options.method === 'GET') {
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve([
                            {
                                slot_id: 1,
                                is_valid: true,
                                updated_at: '2026-12-09T20:00:00.000Z',
                                save_data: { day: 3, money: 240, unlocked_tools: [] },
                            },
                            {
                                slot_id: 2,
                                is_valid: false,
                                updated_at: '2026-12-09T20:05:00.000Z',
                                save_data: { day: 2, money: 9999, unlocked_tools: [] },
                            },
                        ]),
                });
            }

            // Mock utworzenia nowego zapisu na pustym slocie
            if (options.method === 'POST') {
                const body = JSON.parse(options.body);
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            ...body,
                            is_valid: true,
                            updated_at: '2026-12-09T21:00:00.000Z',
                        }),
                });
            }

            // Mock usunięcia zapisu
            if (options.method === 'DELETE') {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({ deleted: true }),
                });
            }
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renderuje aktywny zapis, blokuje uszkodzony slot i oznacza pusty slot', async () => {
        render(<SaveSlots onSelectSlot={vi.fn()} onBack={vi.fn()} />);

        await waitFor(() => {
            expect(screen.getByText('DZIEŃ: 3 | SALDO: 240 $')).toBeInTheDocument();
        });

        // Slot 2 z błędną sumą kontrolną musi być zablokowany
        const corruptedText = screen.getByText('[!] BŁĄD SUMY KONTROLNEJ — ZAPIS USZKODZONY');
        expect(corruptedText.closest('button')).toBeDisabled();

        // Slot 3 pozostaje pusty
        expect(screen.getByText('[ PUSTY SLOT ]')).toBeInTheDocument();
    });

    it('tworzy nowy zapis po kliknięciu pustego slotu i przekazuje go do gry', async () => {
        const onSelectSlotMock = vi.fn();
        render(<SaveSlots onSelectSlot={onSelectSlotMock} onBack={vi.fn()} />);

        const emptySlotBtn = await screen.findByText('[ PUSTY SLOT ]');
        fireEvent.click(emptySlotBtn);

        await waitFor(() => {
            expect(onSelectSlotMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    slot_id: 3,
                    save_data: { day: 1, money: 0, unlocked_tools: [] },
                })
            );
        });
    });

    it('wymaga potwierdzenia usunięcia zapisu (kosz -> ✓) i przywraca stan pustego slotu', async () => {
        render(<SaveSlots onSelectSlot={vi.fn()} onBack={vi.fn()} />);

        await waitFor(() => {
            expect(screen.getByText('DZIEŃ: 3 | SALDO: 240 $')).toBeInTheDocument();
        });

        // Kliknięcie pierwszej ikony kosza (dla Slotu 1)
        const trashButtons = screen.getAllByTitle('Usuń zapis');
        fireEvent.click(trashButtons[0]);

        // Kliknięcie potwierdzenia usunięcia
        const confirmBtn = screen.getByTitle('Potwierdź usunięcie');
        fireEvent.click(confirmBtn);

        await waitFor(() => {
            expect(screen.queryByText('DZIEŃ: 3 | SALDO: 240 $')).not.toBeInTheDocument();
            expect(screen.getAllByText('[ PUSTY SLOT ]')).toHaveLength(2);
        });
    });
});