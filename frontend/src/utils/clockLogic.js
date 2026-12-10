// --- LOGIKA ZEGARA ZMIANY (Clock.jsx) ---
export const SHIFT_DURATION_MS = 0.5 * 60 * 1000; // 30 000 ms czasu rzeczywistego
export const SHIFT_START_MINUTES = 6 * 60;        // 06:00 (360 min)
export const SHIFT_END_MINUTES = 12 * 60;         // 12:00 (720 min)

export const calculateClockState = (elapsedMs, durationMs = SHIFT_DURATION_MS) => {
    if (elapsedMs >= durationMs) {
        return { timeMinutes: SHIFT_END_MINUTES, isEnded: true };
    }
    const virtSpan = SHIFT_END_MINUTES - SHIFT_START_MINUTES;
    const addedMinutes = Math.floor((elapsedMs / durationMs) * virtSpan);
    return {
        timeMinutes: SHIFT_START_MINUTES + addedMinutes,
        isEnded: false,
    };
};

export const formatClockTime = (totalMinutes) => {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `TIME: ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} AM`;
};

