cd ./wasm_rust

# saves
cd ./saves
~/.cargo/bin/wasm-pack build --target nodejs --release --no-typescript --out-dir ../../backend/wasm/wasm_saves
cd ../
rm -f ../backend/wasm/wasm_saves/.gitignore
