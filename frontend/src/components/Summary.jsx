import React from "react";
import "../styles/Summary.css";
import { calculateShiftSummary } from "../utils/gameLogic";

export default function Summary({ day, money, correctDecisions, incorrectDecisions, onNextDay }) {
    const {
        baseSalary,
        sumCorrectDecisions,
        sumIncorrectDecisions,
        sumEarned,
        bonus,
        sum,
    } = calculateShiftSummary(correctDecisions, incorrectDecisions);

    return (
        <div className="summary-screen">
            <div className="summary-panel">
                <div className="summary-header">
                    <div className="summary-title">RAPORT KONCA ZMIANY</div>
                    <div className="summary-subtitle">Dzień {day} zakonczony</div>
                </div>

                <div className="summary-section">
                    <div className="summary-row">
                        <span>Wynagrodzenie podstawowe</span>
                        <span className="val-neutral">{baseSalary}</span>
                    </div>
                    <div className="summary-row">
                        <span>Poprawne decyzje ({correctDecisions})</span>
                        <span className="val-positive">{sumCorrectDecisions}</span>
                    </div>
                    <div className="summary-row">
                        <span>Błędne decyzje ({incorrectDecisions})</span>
                        <span className="val-negative">{sumIncorrectDecisions}</span>
                    </div>
                    <div className="summary-row">
                        <span>Premia za bezbłędne decyzje</span>
                        <span className="val-positive">{bonus}</span>
                    </div>
                </div>

                <div className="summary-totals">
                    <div className="summary-row">
                        <span>Suma zarobiona</span>
                        <span className="val-positive">{sumEarned}</span>
                    </div>
                    <div className="summary-row">
                        <span>Koszty</span>
                        <span className="val-negative">{sumIncorrectDecisions}</span>
                    </div>
                    <div className="summary-row summary-balance">
                        <span>Saldo</span>
                        <span className="val-balance">{sum}</span>
                    </div>
                </div>

                <button
                    className="pixel-btn pixel-btn-primary summary-next-btn"
                    onClick={() => onNextDay(sum)}
                >
                    Zacznij dzien {day + 1}
                </button>
            </div>
        </div>
    );
}

