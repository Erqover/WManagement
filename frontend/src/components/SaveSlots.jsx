import React, { useState, useEffect } from 'react';
import '../styles/MainMenu.css';
import { mapSavesToSlots, getSlotDisplayState } from '../utils/savesLogic';

export default function SaveSlots({ onSelectSlot, onBack }) {
    const [slots, setSlots] = useState({ 1: null, 2: null, 3: null });
    const [confirmingSlot, setConfirmingSlot] = useState(null);

    const loadSlots = () => { // ładowanie zapisów z backendu
        fetch('http://localhost:5000/api/saves')
            .then((res) => res.json())
            .then((data) => {
                setSlots(mapSavesToSlots(data));
            })
            .catch((err) => console.error('Brak połączenia z backendem:', err));
    };

    useEffect(() => {
        loadSlots();
    }, []);

    const handleStartSave = async (slotId) => {
        const currentSlot = slots[slotId];
        const { hasData, isCorrupted } = getSlotDisplayState(currentSlot);

        // blokada ładowania uszkodzonego zapisu
        if (isCorrupted) {
            return;
        }

        // wczytanie slotu
        if (hasData) {
            onSelectSlot(currentSlot);
            return;
        }

        const newSave = {
            slot_id: slotId,
            save_data: {
                day: 1,
                money: 0,
                unlocked_tools: [],
            },
        };

        try {
            const response = await fetch('http://localhost:5000/api/saves/new', { // wysłanie nowego zapisu
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newSave),
            });
            const data = await response.json();
            onSelectSlot(data);
        } catch {
            onSelectSlot({
                slot_id: slotId,
                save_data: { day: 1, money: 0, unlocked_tools: [] },
                updated_at: null,
            });
        }
    };

    const handleDeleteSave = async (slotId) => {
        try {
            await fetch(`http://localhost:5000/api/saves/${slotId}`, {
                method: 'DELETE',
            });
            setSlots((prev) => ({ ...prev, [slotId]: null }));
        } catch (err) {
            console.error('Błąd usuwania zapisu:', err);
        } finally {
            setConfirmingSlot(null);
        }
    };

    return (
        <div
            className="menu-screen"
            style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                width: '100vw',
                height: '100vh',
            }}
        >
            <div className="center-panel" style={{ width: '560px' }}>
                <h2
                    className="game-title"
                    style={{
                        fontSize: '38px',
                        marginBottom: '8px',
                        textAlign: 'center',
                    }}
                >
                    REJESTR ZMIAN
                </h2>
                <div
                    className="game-subtitle"
                    style={{ textAlign: 'center', marginBottom: '32px' }}
                >
                    WYBIERZ PROFIL ZAPISU
                </div>

                <div className="menu-buttons">
                    {[1, 2, 3].map((id) => {
                        const save = slots[id];
                        const isConfirming = confirmingSlot === id;
                        const { hasData, isCorrupted, statusText } = getSlotDisplayState(save);

                        return (
                            <div key={id} className="slot-row">
                                {/* Główny przycisk wyboru slotu */}
                                <button
                                    className={`pixel-btn slot-main-btn ${isCorrupted ? 'slot-corrupted' : ''}`}
                                    onClick={() => handleStartSave(id)}
                                    disabled={isCorrupted}
                                    style={{
                                        textAlign: 'center',
                                        padding: '16px 20px',
                                    }}
                                >
                                    <div>SLOT 0{id}</div>
                                    <div
                                        style={{
                                            fontSize: '18px',
                                            color: isCorrupted ? '#ef4444' : '#6ee7b7',
                                            marginTop: '6px',
                                        }}
                                    >
                                        {statusText}
                                    </div>
                                </button>

                                {/* Sekcja usuwania (aktywna również dla uszkodzonego slotu) */}
                                {hasData && (
                                    <div className="slot-actions">
                                        {!isConfirming ? (
                                            <button
                                                className="action-btn action-trash"
                                                title="Usuń zapis"
                                                onClick={() => setConfirmingSlot(id)}
                                            >
                                                🗑️
                                            </button>
                                        ) : (
                                            <>
                                                <button
                                                    className="action-btn action-confirm"
                                                    title="Potwierdź usunięcie"
                                                    onClick={() => handleDeleteSave(id)}
                                                >
                                                    ✓
                                                </button>
                                                <button
                                                    className="action-btn action-cancel"
                                                    title="Anuluj"
                                                    onClick={() => setConfirmingSlot(null)}
                                                >
                                                    ✕
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    <button
                        className="pixel-btn pixel-btn-quit"
                        onClick={onBack}
                        style={{ marginTop: '16px' }}
                    >
                        POWRÓT DO MENU
                    </button>
                </div>
            </div>
        </div>
    );
}