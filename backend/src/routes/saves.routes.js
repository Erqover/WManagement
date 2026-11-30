const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const wasm_test = require('../../wasm/wasm_saves/wasm_saves');

const router = express.Router();

console.log(wasm_test.add(1n, 3n));

// save path
const SAVES_PATH = path.join(__dirname, '../../data/saves.json');

// checksum key
const CHECKSUM_SECRET = process.env.SAVE_CHECKSUM_SECRET || 'chemzero-hazmat-integrity-key-v1';

// przerobienie danych na string do obliczenia sumy kontrolnej
const canonicalStringify = (value) => {
    if (value === null || typeof value !== 'object') {
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        return `[${value.map(canonicalStringify).join(',')}]`;
    }
    const sortedKeys = Object.keys(value).sort();
    const entries = sortedKeys.map(
        (key) => `${JSON.stringify(key)}:${canonicalStringify(value[key])}`
    );
    return `{${entries.join(',')}}`;
};

// obliczanie sumy kontrolnej dla zapisu
const calculateSaveChecksum = ({ slot_id, save_data, updated_at }) => {
    const payload = canonicalStringify({
        slot_id: Number(slot_id),
        save_data,
        updated_at,
    });

    return crypto
        .createHmac('sha256', CHECKSUM_SECRET)
        .update(payload, 'utf8')
        .digest('hex');
};

// weryfikacja sumy kontrolnej przy wczytywaniu zapisu
const verifySaveChecksum = (slot) => {
    // sprawadzanie czy slot nie jest pusty
    if (!slot || !slot.updated_at) {
        return true;
    }
    // sprawdzanie czy klucz jest poprawnej długości
    if (typeof slot.checksum !== 'string' || slot.checksum.length !== 64) {
        return false;
    }

    const expectedChecksum = calculateSaveChecksum(slot);
    const actualBuffer = Buffer.from(slot.checksum, 'hex');
    const expectedBuffer = Buffer.from(expectedChecksum, 'hex');

    if (actualBuffer.length !== expectedBuffer.length) {
        return false;
    }

    return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
};

// odczyt z pliku
const readSaves = async () => {
    const data = await fs.readFile(SAVES_PATH, 'utf-8');
    return JSON.parse(data);
};

// zapis do pliku
const writeSaves = async (data) => {
    await fs.writeFile(SAVES_PATH, JSON.stringify(data, null, 2), 'utf-8');
};

// pobieranie zapisów
router.get('/', async (req, res) => {
    try {
        const saves = await readSaves();
        const verifiedSaves = saves.map((slot) => {
            const isValid = verifySaveChecksum(slot);
            if (!isValid) {
                console.warn(`[WARN] Wykryto niezgodność sumy kontrolnej w slocie ${slot.slot_id}`);
            }
            return {
                ...slot, // kopiowanie wszystkich danuch z slotu
                is_valid: isValid,
            };
        });
        res.json(verifiedSaves);
    } catch (err) {
        res.status(500).json({ error: 'Nie udało się odczytać zapisów' });
    }
});

// pobieranie jednego slotu
router.get('/:id', async (req, res) => {
    try {
        const slotId = Number(req.params.id);
        const saves = await readSaves();
        const slot = saves.find((s) => s.slot_id === slotId);

        if (!slot) {
            return res.status(404).json({ error: 'Nieprawidłowy slot' });
        }

        // blokowanie slotu
        if (!verifySaveChecksum(slot)) {
            return res.status(422).json({
                error: 'Nieprawidłowa suma kontrolna zapisu — plik został zmodyfikowany lub uszkodzony',
                slot_id: slotId,
                is_valid: false,
            });
        }

        res.json({ ...slot, is_valid: true });
    } catch (err) {
        res.status(500).json({ error: 'Nie udało się odczytać zapisu' });
    }
});

// POST /api/saves/new - stworzenie nowego save'a
router.post('/new', async (req, res) => {
    try {
        const slot_id = Number(req.body.slot_id);
        const save_data = req.body.save_data;

        if (!save_data || typeof save_data !== 'object') {
            return res.status(400).json({ error: 'Nieprawidłowe dane zapisu' });
        }

        const saves = await readSaves();
        const slotIndex = saves.findIndex((s) => s.slot_id === slot_id);

        if (slotIndex === -1) {
            return res.status(404).json({ error: 'Nieprawidłowy slot' });
        }

        const updated_at = new Date().toISOString();
        const checksum = calculateSaveChecksum({
            slot_id,
            save_data,
            updated_at,
        });

        saves[slotIndex] = {
            ...saves[slotIndex],
            slot_id,
            save_data,
            updated_at,
            checksum,
        };

        await writeSaves(saves);
        console.log('[DEBUG] Zapisano slot z sumą kontrolną:', saves[slotIndex]);
        res.json({ ...saves[slotIndex], is_valid: true });
    } catch (err) {
        res.status(500).json({ error: 'Błąd podczas zapisywania danych' });
    }
});

// usunięcie save'a - DELETE /api/saves/:id
router.delete('/:id', async (req, res) => {
    try {
        const slotId = Number(req.params.id);
        const saves = await readSaves();
        const slotIndex = saves.findIndex((s) => s.slot_id === slotId);

        if (slotIndex === -1) {
            return res.status(404).json({ error: 'Nieprawidłowy slot' });
        }

        // przypisanie danych domyślnych
        saves[slotIndex] = {
            slot_id: slotId,
            save_data: { day: 1, money: 0, unlocked_tools: [] },
            updated_at: null,
            checksum: null,
        };

        await writeSaves(saves);
        res.json({
            message: 'Zapis usunięty pomyślnie',
            slot: { ...saves[slotIndex], is_valid: true },
        });
    } catch (err) {
        res.status(500).json({ error: 'Błąd podczas usuwania danych' });
    }
});

module.exports = router;
