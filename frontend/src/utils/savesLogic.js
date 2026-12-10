// --- LOGIKA SLOTÓW ZAPISU (SaveSlots.jsx) ---
export const mapSavesToSlots = (savesArray) => {
    const map = { 1: null, 2: null, 3: null };
    if (!Array.isArray(savesArray)) return map;

    savesArray.forEach((save) => {
        if (save && (save.slot_id === 1 || save.slot_id === 2 || save.slot_id === 3)) {
            map[save.slot_id] = save;
        }
    });
    return map;
};

export const getSlotDisplayState = (save) => {
    const hasData = Boolean(save && save.save_data && save.updated_at);
    const isCorrupted = Boolean(hasData && save.is_valid === false);

    let statusText = '[ PUSTY SLOT ]';
    if (isCorrupted) {
        statusText = '[!] BŁĄD SUMY KONTROLNEJ — ZAPIS USZKODZONY';
    } else if (hasData) {
        statusText = `DZIEŃ: ${save.save_data.day} | SALDO: ${save.save_data.money} $`;
    }

    return { hasData, isCorrupted, statusText };
};