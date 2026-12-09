import React, { useState } from 'react';
import MainMenu from './components/MainMenu';
import SaveSlots from './components/SaveSlots';
import GameScreen from './components/GameScreen';

export default function App() {
    const [screen, setScreen] = useState('MAIN_MENU');
    const [activeSave, setActiveSave] = useState(null);

    const handleStartGame = (saveData) => {
        setActiveSave(saveData);
        setScreen('GAME');
    };

    return (
        <div style={{ width: '100vw', height: '100vh', background: '#0d1110' }}>
            {screen === 'MAIN_MENU' && (
                <MainMenu
                    onNewGame={() => setScreen('SAVES')}
                    onContinue={() => setScreen('SAVES')}
                />
            )}

            {screen === 'SAVES' && (
                <SaveSlots
                    onSelectSlot={handleStartGame}
                    onBack={() => setScreen('MAIN_MENU')}
                />
            )}

            {screen === 'GAME' && (
                <GameScreen
                    saveData={activeSave}
                    onBackToMenu={() => setScreen('MAIN_MENU')} />
            )}
        </div>
    );
}
