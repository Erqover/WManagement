// frontend/src/utils/gameLogic.js

export const getGameDateObj = (dayNumber) => {
    const date = new Date(2026, 10, 12); // data startowa dla dnia 1 (12.11.2026)
    date.setDate(date.getDate() + (dayNumber - 1));
    return date;
};

export const formatDate = (dateObj) => {
    const day = String(dateObj.getDate()).padStart(2, '0');
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const year = dateObj.getFullYear();
    return `${day}.${month}.${year}`;
};

export const MANIFEST_TEMPLATES = [
    {
        carrier: 'CHEM-TRANS',
        items: '20x Acid, 10x Solvents',
        declaredQty: 30,
        actualQty: 30,
        expDate: new Date(2026, 9, 24),
        hasSignature: false,
    },
    {
        carrier: 'BIO-LOGISTIC',
        items: '15x Chlorine Drums',
        declaredQty: 15,
        actualQty: 15,
        expDate: new Date(2027, 2, 15),
        hasSignature: true,
    },
    {
        carrier: 'NORD-CHEM',
        items: '12x Mercury Vials',
        declaredQty: 12,
        actualQty: 9,
        expDate: new Date(2027, 5, 1),
        hasSignature: true,
    },
    {
        carrier: 'ALFA-CARGO',
        items: '40x Neutralizer',
        declaredQty: 40,
        actualQty: 40,
        expDate: new Date(2027, 0, 10),
        hasSignature: true,
    },
];

export const getManifestByIndex = (index) => {
    const template = MANIFEST_TEMPLATES[index % MANIFEST_TEMPLATES.length];
    return {
        ...template,
        id: `#${903 + index}-CH`,
    };
};

export const validateManifest = (manifest, currentGameDate) => {
    const errors = [];

    if (manifest.expDate < currentGameDate) {
        errors.push('PRZETERMINOWANY TOWAR');
    }
    if (manifest.declaredQty !== manifest.actualQty) {
        errors.push(`NIEZGODNA ILOŚĆ (${manifest.actualQty}/${manifest.declaredQty})`);
    }
    if (!manifest.hasSignature) {
        errors.push('BRAK PODPISU');
    }

    return {
        isValid: errors.length === 0,
        errors,
    };
};

export const calculateShiftSummary = (correctDecisions, incorrectDecisions) => {
    const baseSalary = 100;
    const correctDecisionRate = 50;
    const incorrectDecisionRate = 30;

    const sumCorrectDecisions = correctDecisions * correctDecisionRate;
    const sumIncorrectDecisions = incorrectDecisions * incorrectDecisionRate;


    let bonus = 0;
    if (sumIncorrectDecisions == 0 && sumCorrectDecisions > 0) {
        bonus = 150;
    }
    const sum = baseSalary + sumCorrectDecisions - sumIncorrectDecisions + bonus;
    const sumEarned = baseSalary + sumCorrectDecisions + bonus;
    return {
        baseSalary,
        sumCorrectDecisions,
        sumIncorrectDecisions,
        sumEarned,
        bonus,
        sum,
    };
};

