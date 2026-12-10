const express = require('express');
const fs = require('fs/promises');
const path = require('path');

const router = express.Router();
const DAYS_PATH = path.join(__dirname, '../../data/days.json');
const RULES_PATH = path.join(__dirname, '../../data/rules.json');

const { resolveDayConfig } = require('../utils/daysLogic')

router.get('/:day', async (req, res) => {
    try {
        const dayNum = Number(req.params.day);

        const [daysRaw, rulesRaw] = await Promise.all([
            fs.readFile(DAYS_PATH, 'utf-8'),
            fs.readFile(RULES_PATH, 'utf-8'),
        ]);

        const days = JSON.parse(daysRaw);
        const rules = JSON.parse(rulesRaw);

        res.json(resolveDayConfig(days, rules, dayNum));
    } catch (err) {
        console.error('Błąd odczytu days.json:', err);
        res.status(500).json({ error: 'Nie udało się pobrać danych dnia' });
    }
});

module.exports = router;