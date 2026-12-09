use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::Sha256;
use std::collections::HashSet;
use subtle::ConstantTimeEq;
use wasm_bindgen::prelude::*;

type HmacSha256 = Hmac<Sha256>;

const DEFAULT_CHECKSUM_SECRET: &str = "chemzero-hazmat-integrity-key-v1";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SaveSlot {
    slot_id: u32,
    save_data: Value,
    updated_at: Option<String>,
    checksum: Option<String>,
}

#[derive(Serialize)]
struct VerifiedSlot {
    #[serde(flatten)]
    slot: SaveSlot,
    is_valid: bool,
}

#[derive(Serialize)]
struct MutationOutput {
    updated_saves_json: String,
    response: Value,
}

#[derive(Serialize)]
struct RouteError {
    status: u16,
    body: Value,
}

fn to_js_json<T: Serialize>(val: &T) -> Result<JsValue, JsError> {
    let serializer = serde_wasm_bindgen::Serializer::json_compatible();
    val.serialize(&serializer)
        .map_err(|e| JsError::new(&e.to_string()))
}

fn route_err(status: u16, body: Value) -> JsValue {
    let serializer = serde_wasm_bindgen::Serializer::json_compatible();
    RouteError { status, body }
        .serialize(&serializer)
        .unwrap_or(JsValue::NULL)
}

fn resolve_secret(secret: Option<String>) -> String {
    secret
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_CHECKSUM_SECRET.to_string())
}

fn validate_saves_invariants(saves: &[SaveSlot]) -> Result<(), &'static str> {
    if saves.is_empty() {
        return Err("Plik zapisów nie może być pusty");
    }

    let mut seen_ids = HashSet::with_capacity(saves.len());
    for slot in saves {
        if !seen_ids.insert(slot.slot_id) {
            return Err("Naruszenie spójności: zduplikowane slot_id");
        }
        if !slot.save_data.is_object() {
            return Err("Naruszenie spójności: save_data musi być obiektem JSON");
        }
        match (&slot.updated_at, &slot.checksum) {
            (None, None) | (Some(_), Some(_)) => {}
            _ => return Err("Naruszenie spójności: niespójny stan updated_at i checksum"),
        }
    }

    Ok(())
}

fn canonical_stringify(value: &Value) -> String {
    match value {
        Value::Null | Value::Bool(_) | Value::Number(_) | Value::String(_) => {
            serde_json::to_string(value).unwrap_or_default()
        }
        Value::Array(arr) => {
            let items: Vec<String> = arr.iter().map(canonical_stringify).collect();
            format!("[{}]", items.join(","))
        }
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            let entries: Vec<String> = keys
                .into_iter()
                .map(|k| {
                    let key_json = serde_json::to_string(k).unwrap_or_default();
                    let val_json = canonical_stringify(&map[k]);
                    format!("{}:{}", key_json, val_json)
                })
                .collect();
            format!("{{{}}}", entries.join(","))
        }
    }
}

fn calculate_save_checksum(
    slot_id: u32,
    save_data: &Value,
    updated_at: &str,
    secret: &str,
) -> String {
    let payload_obj = json!({
        "slot_id": slot_id,
        "save_data": save_data,
        "updated_at": updated_at,
    });
    let payload = canonical_stringify(&payload_obj);

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC przyjmuje dowolną długość klucza");
    mac.update(payload.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

fn verify_save_checksum(slot: &SaveSlot, secret: &str) -> bool {
    let Some(updated_at) = &slot.updated_at else {
        return slot.checksum.is_none();
    };

    let Some(checksum) = &slot.checksum else {
        return false;
    };

    if checksum.len() != 64 {
        return false;
    }

    let expected_hex = calculate_save_checksum(slot.slot_id, &slot.save_data, updated_at, secret);

    let (Ok(actual_bytes), Ok(expected_bytes)) = (hex::decode(checksum), hex::decode(expected_hex))
    else {
        return false;
    };

    if actual_bytes.len() != expected_bytes.len() {
        return false;
    }

    actual_bytes.ct_eq(&expected_bytes).into()
}

// GET /api/saves
#[wasm_bindgen]
pub fn verify_all_saves(saves_json: &str, secret: Option<String>) -> Result<JsValue, JsError> {
    let secret = resolve_secret(secret);
    let saves: Vec<SaveSlot> = serde_json::from_str(saves_json)
        .map_err(|e| JsError::new(&format!("Błąd parsowania JSON: {e}")))?;

    let verified: Vec<VerifiedSlot> = saves
        .into_iter()
        .map(|slot| {
            let is_valid = verify_save_checksum(&slot, &secret);
            VerifiedSlot { slot, is_valid }
        })
        .collect();

    to_js_json(&verified)
}

// GET /api/saves/:id
#[wasm_bindgen]
pub fn get_verified_slot(
    saves_json: &str,
    slot_id: u32,
    secret: Option<String>,
) -> Result<JsValue, JsValue> {
    let secret = resolve_secret(secret);
    let saves: Vec<SaveSlot> = serde_json::from_str(saves_json)
        .map_err(|_| route_err(500, json!({ "error": "Nie udało się odczytać zapisu" })))?;

    let Some(slot) = saves.into_iter().find(|s| s.slot_id == slot_id) else {
        return Err(route_err(404, json!({ "error": "Nieprawidłowy slot" })));
    };

    if !verify_save_checksum(&slot, &secret) {
        return Err(route_err(
            422,
            json!({
                "error": "Nieprawidłowa suma kontrolna zapisu — plik został zmodyfikowany lub uszkodzony",
                "slot_id": slot_id,
                "is_valid": false,
            }),
        ));
    }

    to_js_json(&VerifiedSlot {
        slot,
        is_valid: true,
    })
    .map_err(|_| route_err(500, json!({ "error": "Błąd serializacji odpowiedzi" })))
}

// POST /api/saves/new
#[wasm_bindgen]
pub fn create_new_save(
    saves_json: &str,
    slot_id: u32,
    save_data_js: JsValue,
    updated_at: &str,
    secret: Option<String>,
) -> Result<JsValue, JsValue> {
    let save_data: Value = serde_wasm_bindgen::from_value(save_data_js)
        .map_err(|_| route_err(400, json!({ "error": "Nieprawidłowe dane zapisu" })))?;

    if !save_data.is_object() || updated_at.trim().is_empty() {
        return Err(route_err(
            400,
            json!({ "error": "Nieprawidłowe dane zapisu" }),
        ));
    }

    let secret = resolve_secret(secret);
    let mut saves: Vec<SaveSlot> = serde_json::from_str(saves_json)
        .map_err(|_| route_err(500, json!({ "error": "Błąd podczas odczytu zapisów" })))?;

    let Some(slot) = saves.iter_mut().find(|s| s.slot_id == slot_id) else {
        return Err(route_err(404, json!({ "error": "Nieprawidłowy slot" })));
    };

    let checksum = calculate_save_checksum(slot_id, &save_data, updated_at, &secret);

    slot.save_data = save_data;
    slot.updated_at = Some(updated_at.to_string());
    slot.checksum = Some(checksum);

    let response = serde_json::to_value(VerifiedSlot {
        slot: slot.clone(),
        is_valid: true,
    })
    .map_err(|_| route_err(500, json!({ "error": "Błąd serializacji slotu" })))?;

    // Weryfikacja niezmienników całego stanu przed zatwierdzeniem transakcji
    validate_saves_invariants(&saves)
        .map_err(|msg| route_err(422, json!({ "error": msg })))?;

    let updated_saves_json = serde_json::to_string_pretty(&saves)
        .map_err(|_| route_err(500, json!({ "error": "Błąd serializacji pliku zapisów" })))?;

    to_js_json(&MutationOutput {
        updated_saves_json,
        response,
    })
    .map_err(|_| route_err(500, json!({ "error": "Błąd serializacji odpowiedzi" })))
}

// DELETE /api/saves/:id
#[wasm_bindgen]
pub fn delete_save(saves_json: &str, slot_id: u32) -> Result<JsValue, JsValue> {
    let mut saves: Vec<SaveSlot> = serde_json::from_str(saves_json)
        .map_err(|_| route_err(500, json!({ "error": "Błąd podczas odczytu zapisów" })))?;

    let Some(slot) = saves.iter_mut().find(|s| s.slot_id == slot_id) else {
        return Err(route_err(404, json!({ "error": "Nieprawidłowy slot" })));
    };

    *slot = SaveSlot {
        slot_id,
        save_data: json!({ "day": 1, "money": 0, "unlocked_tools": [] }),
        updated_at: None,
        checksum: None,
    };

    let response = json!({
        "message": "Zapis usunięty pomyślnie",
        "slot": VerifiedSlot {
            slot: slot.clone(),
            is_valid: true,
        }
    });

    validate_saves_invariants(&saves)
        .map_err(|msg| route_err(422, json!({ "error": msg })))?;

    let updated_saves_json = serde_json::to_string_pretty(&saves)
        .map_err(|_| route_err(500, json!({ "error": "Błąd serializacji pliku zapisów" })))?;

    to_js_json(&MutationOutput {
        updated_saves_json,
        response,
    })
    .map_err(|_| route_err(500, json!({ "error": "Błąd serializacji odpowiedzi" })))
}
