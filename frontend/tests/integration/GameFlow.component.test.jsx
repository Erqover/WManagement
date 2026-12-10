// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import GameScreen from '../../src/components/GameScreen';

// Zastępujemy Clock kontrolowanym komponentem testowym, aby wywołać koniec zmiany bez czekania 6 minut
vi.mock('../../src/components/Clock', () => ({
    default: function MockClock({ isRunning, onEnd }) {
        return (
            <div data-testid="mock-clock">
                <span>{isRunning ? 'CLOCK_RUNNING' : 'CLOCK_PAUSED'}</span>
                <button data-testid="trigger-day-end" onClick={onEnd}>
                    Zakończ zmianę
                </button>
            </div>
        );
    },
}));

describe('Testy komponentowe: Współpraca GameScreen <-> Clock <-> Summary', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        global.fetch = vi.fn((url) => {
            if (url.includes('/api/days/')) {
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            title: 'DZIEŃ 01 — WDROŻENIE',
                            briefing: 'Sprawdzaj daty ważności i podpisy.',
                            rules: [
                                { id: 'CHECK_EXPIRATION', label: 'SPRAWDŹ DATĘ WAŻNOŚCI' },
                            ],
                        }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ status: 'ok' }),
            });
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('start zmiany w GameScreen chowa poranną notatkę, pokazuje manifest i uruchamia Clock', async () => {
        const mockSave = {
            slot_id: 1,
            save_data: { day: 1, money: 0, unlocked_tools: [] },
        };

        await act(async () => {
            render(<GameScreen saveData={mockSave} onBackToMenu={vi.fn()} />);
        });

        expect(screen.getByTestId('mock-clock')).toHaveTextContent('CLOCK_PAUSED');
        expect(screen.getByText(/KIEROWNICTWO ZMIANY CHEMZERO/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /NASTĘPNA DOSTAWA/i }));

        act(() => {
            vi.advanceTimersByTime(600);
        });

        expect(screen.getByTestId('mock-clock')).toHaveTextContent('CLOCK_RUNNING');
        expect(screen.getByText(/DELIVERY MANIFEST #903-CH/i)).toBeInTheDocument();
    });

    it('zakończenie dnia przez Clock otwiera Summary z bilansem (w tym premią 150) i przenosi saldo na Dzień 2', async () => {
        const mockSave = {
            slot_id: 1,
            save_data: { day: 1, money: 0, unlocked_tools: [] },
        };

        let view;
        await act(async () => {
            view = render(<GameScreen saveData={mockSave} onBackToMenu={vi.fn()} />);
        });

        // 1. Rozpoczęcie zmiany
        fireEvent.click(screen.getByRole('button', { name: /NASTĘPNA DOSTAWA/i }));
        act(() => {
            vi.advanceTimersByTime(600);
        });

        // 2. Bezbłędne odrzucenie wadliwego manifestu #903-CH (+50 $)
        const manifestDoc = screen.getByText(/DELIVERY MANIFEST #903-CH/i).closest('.manifest-document');
        const rejectStamp = screen.getByRole('button', { name: /ODRZUĆ/i });

        fireEvent.dragStart(rejectStamp, {
            dataTransfer: { setData: vi.fn(), effectAllowed: 'move' },
        });
        fireEvent.drop(manifestDoc, {
            clientX: 100,
            clientY: 100,
            dataTransfer: { getData: () => 'REJECTED' },
        });

        expect(screen.getByText(/DECYZJA POPRAWNA \(\+50 \$\)/i)).toBeInTheDocument();

        // 3. Wyzwolenie końca dnia -> render komponentu Summary z premią za bezbłędne decyzje
        fireEvent.click(screen.getByTestId('trigger-day-end'));

        expect(screen.getByText('RAPORT KONCA ZMIANY')).toBeInTheDocument();
        expect(screen.getByText('Dzień 1 zakonczony')).toBeInTheDocument();
        expect(screen.getByText('Poprawne decyzje (1)')).toBeInTheDocument();
        expect(screen.getByText('Premia za bezbłędne decyzje')).toBeInTheDocument();
        expect(view.container.querySelector('.val-balance')).toHaveTextContent('300'); // 100 bazowe + 50 decyzja + 150 premia

        // 4. Przejście do Dnia 2 z poziomu Summary
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /Zacznij dzien 2/i }));
        });

        expect(screen.getByText(/DAY 02/i)).toBeInTheDocument();
        expect(screen.getByText(/SALDO: 300 \$/i)).toBeInTheDocument();
    });
});