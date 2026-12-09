import React from "react";
import "../styles/Summary.css";

const baseSalary = 100;
const correctDecision = 50;
const incorrectDecision = 30;

export default function Summary({ day, money, correctDecisions, incorrectDecisions, onNextDay }) {
    const sumCorrectDecisions = correctDecisions * correctDecision;
    const sumIncorrectDecisions = incorrectDecisions * incorrectDecision;
    const sumEarned = baseSalary + sumCorrectDecisions;
    const sum = baseSalary + sumCorrectDecisions - sumIncorrectDecisions;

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
