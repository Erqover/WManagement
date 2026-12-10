import React, { useState, useEffect } from "react";
import {
    SHIFT_START_MINUTES,
    SHIFT_DURATION_MS,
    calculateClockState,
    formatClockTime,
} from "../utils/clockLogic";

function Clock({ isRunning, onEnd }) {
    const [time, setTime] = useState(SHIFT_START_MINUTES);

    useEffect(() => {
        if (!isRunning) return;

        const start = performance.now();
        const interval = setInterval(() => {
            const elapsed = performance.now() - start;
            const { timeMinutes, isEnded } = calculateClockState(elapsed, SHIFT_DURATION_MS);

            setTime(timeMinutes);
            if (isEnded) {
                clearInterval(interval);
                onEnd();
            }
        }, 100);

        return () => clearInterval(interval);
    }, [isRunning, onEnd]);

    return <span>{formatClockTime(time)}</span>;
}

export default Clock;