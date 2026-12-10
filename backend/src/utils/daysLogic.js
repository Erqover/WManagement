// backend/src/utils/daysLogic.js

const resolveDayConfig = (days, rules, dayNum) => {
    const sortedDays = [...days].sort((a, b) => a.day - b.day);
    const exactDay = sortedDays.find((d) => d.day === dayNum);
    const effectiveConfig =
        exactDay ||
        [...sortedDays].reverse().find((d) => d.day <= dayNum) ||
        sortedDays[0];

    const activeRules = (effectiveConfig?.rulesId || [])
        .map((id) => rules.find((r) => r.id === id))
        .filter(Boolean);

    return {
        day: dayNum,
        hasBriefing: Boolean(exactDay),
        title: exactDay ? exactDay.title : `DZIEŃ ${dayNum}`,
        briefing: exactDay
            ? exactDay.briefing
            : 'Brak nowych wytycznych. Obowiązują dotychczasowe zasady',
        rules: activeRules,
    };
};

module.exports = { resolveDayConfig };