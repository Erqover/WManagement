const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const {
    verify_all_saves,
    get_verified_slot,
    create_new_save,
    delete_save,
} = require('../../wasm/wasm_saves');

const router = express.Router();

const SAVES_PATH = path.join(__dirname, '../../data/saves.json');
const DATA_DIR = path.dirname(SAVES_PATH);
const SAVES_BASENAME = path.basename(SAVES_PATH);
const CHECKSUM_SECRET = process.env.SAVE_CHECKSUM_SECRET;

let transactionQueue = Promise.resolve();

const withTransaction = (work) => {
    const next = transactionQueue.then(() => work());
    // Zapobiega zablokowaniu kolejki w razie błędu poprzedniej transakcji
    transactionQueue = next.catch(() => {});
    return next;
};

const atomicDurableWrite = async (targetPath, content) => {
    const parentDir = path.dirname(targetPath);
    const tempPath = path.join(
        parentDir,
        `.${path.basename(targetPath)}.${process.pid}.${crypto.randomUUID()}.tmp`
    );

    let fileHandle;
    try {
        fileHandle = await fs.open(tempPath, 'wx');
        await fileHandle.writeFile(content, 'utf-8');

        await fileHandle.sync();
        await fileHandle.close();
        fileHandle = undefined;

        await fs.rename(tempPath, targetPath);

        if (process.platform !== 'win32') {
            const dirHandle = await fs.open(parentDir, 'r');
            try {
                await dirHandle.sync();
            } finally {
                await dirHandle.close();
            }
        }
    } catch (err) {
        if (fileHandle) {
            await fileHandle.close().catch(() => {});
        }
        await fs.unlink(tempPath).catch(() => {});
        throw err;
    }
};

const cleanupOrphanedTempFiles = async () => {
    try {
        const entries = await fs.readdir(DATA_DIR);
        const prefix = `.${SAVES_BASENAME}.`;
        for (const name of entries) {
            if (name.startsWith(prefix) && name.endsWith('.tmp')) {
                await fs.unlink(path.join(DATA_DIR, name)).catch(() => {});
            }
        }
    } catch {
    }
};

cleanupOrphanedTempFiles();

const readSavesRaw = () => fs.readFile(SAVES_PATH, 'utf-8');

// GET /api/saves
router.get('/', async (req, res) => {
    try {
        await transactionQueue;
        const rawJson = await readSavesRaw();
        const verifiedSaves = verify_all_saves(rawJson, CHECKSUM_SECRET);

        for (const slot of verifiedSaves) {
            if (!slot.is_valid) {
                console.warn(`[WARN] Wykryto niezgodność sumy kontrolnej w slocie ${slot.slot_id}`);
            }
        }

        res.json(verifiedSaves);
    } catch (err) {
        res.status(500).json({ error: 'Nie udało się odczytać zapisów' });
    }
});

// GET /api/saves/:id
router.get('/:id', async (req, res) => {
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId < 0) {
        return res.status(404).json({ error: 'Nieprawidłowy slot' });
    }

    try {
        await transactionQueue;
        const rawJson = await readSavesRaw();
        const slot = get_verified_slot(rawJson, slotId, CHECKSUM_SECRET);
        res.json(slot);
    } catch (err) {
        if (err && err.status) {
            return res.status(err.status).json(err.body);
        }
        res.status(500).json({ error: 'Nie udało się odczytać zapisu' });
    }
});

// POST /api/saves/new - transakcyjny zapis slotu
router.post('/new', async (req, res) => {
    const slotId = Number(req.body.slot_id);
    const saveData = req.body.save_data;

    if (!saveData || typeof saveData !== 'object' || Array.isArray(saveData)) {
        return res.status(400).json({ error: 'Nieprawidłowe dane zapisu' });
    }

    if (!Number.isInteger(slotId) || slotId < 0) {
        return res.status(404).json({ error: 'Nieprawidłowy slot' });
    }

    try {
        const response = await withTransaction(async () => {
            const rawJson = await readSavesRaw();
            const updatedAt = new Date().toISOString();

            const { updated_saves_json, response: slotResponse } = create_new_save(
                rawJson,
                slotId,
                saveData,
                updatedAt,
                CHECKSUM_SECRET
            );

            await atomicDurableWrite(SAVES_PATH, updated_saves_json);
            return slotResponse;
        });

        console.log('[DEBUG] Zapisano slot:', response);
        res.json(response);
    } catch (err) {
        if (err && err.status) {
            return res.status(err.status).json(err.body);
        }
        res.status(500).json({ error: 'Błąd podczas zapisywania danych' });
    }
});

// DELETE /api/saves/:id - transakcyjne czyszczenie slotu
router.delete('/:id', async (req, res) => {
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId < 0) {
        return res.status(404).json({ error: 'Nieprawidłowy slot' });
    }

    try {
        const response = await withTransaction(async () => {
            const rawJson = await readSavesRaw();
            const { updated_saves_json, response: deleteResponse } = delete_save(rawJson, slotId);

            await atomicDurableWrite(SAVES_PATH, updated_saves_json);
            return deleteResponse;
        });

        res.json(response);
    } catch (err) {
        if (err && err.status) {
            return res.status(err.status).json(err.body);
        }
        res.status(500).json({ error: 'Błąd podczas usuwania danych' });
    }
});

module.exports = router;
