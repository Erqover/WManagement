const autocannon = require('autocannon');
const assert = require('node:assert');

const BASE_URL = 'http://localhost:5000';

function runBenchmark(options) {
    return new Promise((resolve, reject) => {
        const instance = autocannon(options, (err, result) => {
            if (err) return reject(err);
            resolve(result);
        });
        autocannon.track(instance, { renderProgressBar: true });
    });
}

async function runPerformanceSuite() {
    console.log('=== START TESTÓW WYDAJNOŚCIOWYCH CHEMZERO ===\n');

    // SCENARIUSZ 1: Wysokie obciążenie odczytu wytycznych dnia (GET /api/days/2)
    console.log('1. Test obciążeniowy GET /api/days/2 (50 połączeń przez 10s)...');
    const daysResult = await runBenchmark({
        url: `${BASE_URL}/api/days/2`,
        method: 'GET',
        connections: 50,
        duration: 10,
    });

    console.log(`\n[WYNIK GET /days] Średnie opóźnienie: ${daysResult.latency.average} ms | p99: ${daysResult.latency.p99} ms | Req/s: ${daysResult.requests.average} | Błędy: ${daysResult.errors + daysResult.non2xx}\n`);

    assert.strictEqual(daysResult.errors, 0, 'Wykryto błędy połączenia w teście GET /days');
    assert.strictEqual(daysResult.non2xx, 0, 'Wykryto odpowiedzi inne niż 2xx w teście GET /days');
    assert.ok(daysResult.latency.average < 100, `Zbyt wysokie średnie opóźnienie GET /days: ${daysResult.latency.average} ms`);

    // SCENARIUSZ 2: Wysokie obciążenie odczytu slotów zapisu (GET /api/saves)
    console.log('2. Test obciążeniowy GET /api/saves (50 połączeń przez 5s)...');
    const savesReadResult = await runBenchmark({
        url: `${BASE_URL}/api/saves`,
        method: 'GET',
        connections: 50,
        duration: 5,
    });

    console.log(`\n[WYNIK GET /saves] Średnie opóźnienie: ${savesReadResult.latency.average} ms | p99: ${savesReadResult.latency.p99} ms | Req/s: ${savesReadResult.requests.average} | Błędy: ${savesReadResult.errors + savesReadResult.non2xx}\n`);

    assert.strictEqual(savesReadResult.errors, 0, 'Wykryto błędy połączenia w teście GET /saves');
    assert.strictEqual(savesReadResult.non2xx, 0, 'Wykryto odpowiedzi inne niż 2xx w teście GET /saves');

    // SCENARIUSZ 3: Sekwencyjny test zapisu stanu gry (POST /api/saves/new — 50 zapisów pod rząd)
    console.log('3. Test wydajności zapisu POST /api/saves/new (50 sekwencyjnych zapisów)...');
    const writeResult = await runBenchmark({
        url: `${BASE_URL}/api/saves/new`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            slot_id: 3,
            save_data: { day: 1, money: 150, unlocked_tools: [] },
        }),
        connections: 1,
        amount: 50,
    });

    console.log(`\n[WYNIK POST /saves/new] Średnie opóźnienie: ${writeResult.latency.average} ms | p99: ${writeResult.latency.p99} ms | Req/s: ${writeResult.requests.average} | Błędy: ${writeResult.errors + writeResult.non2xx}\n`);

    assert.strictEqual(writeResult.errors, 0, 'Wykryto błędy połączenia w teście POST');
    assert.strictEqual(writeResult.non2xx, 0, 'Wykryto odpowiedzi inne niż 2xx w teście POST');

    // Sprzątanie po teście zapisu
    await fetch(`${BASE_URL}/api/saves/3`, { method: 'DELETE' });

    console.log('=== WSZYSTKIE TESTY WYDAJNOŚCIOWE ZAKOŃCZONE SUKCESEM ===');
}

runPerformanceSuite().catch((err) => {
    console.error('BŁĄD TESTU WYDAJNOŚCIOWEGO:', err);
    process.exit(1);
});