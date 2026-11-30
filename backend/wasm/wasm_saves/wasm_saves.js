/**
 * @param {bigint} left
 * @param {bigint} right
 * @returns {bigint}
 */
function add(left, right) {
    const ret = wasm.add(left, right);
    return BigInt.asUintN(64, ret);
}
exports.add = add;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./wasm_saves_bg.js": import0,
    };
}

const wasmPath = `${__dirname}/wasm_saves_bg.wasm`;
const wasmBytes = require('fs').readFileSync(wasmPath);
const wasmModule = new WebAssembly.Module(wasmBytes);
let wasmInstance = new WebAssembly.Instance(wasmModule, __wbg_get_imports());
let wasm = wasmInstance.exports;
wasm.__wbindgen_start();
