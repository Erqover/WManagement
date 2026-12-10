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

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn sample_empty_slot(slot_id: u32) -> SaveSlot {
        SaveSlot {
            slot_id,
            save_data: json!({ "day": 1, "money": 0, "unlocked_tools": [] }),
            updated_at: None,
            checksum: None,
        }
    }

    fn sample_signed_slot(slot_id: u32, data: Value, updated_at: &str, secret: &str) -> SaveSlot {
        let checksum = calculate_save_checksum(slot_id, &data, updated_at, secret);
        SaveSlot {
            slot_id,
            save_data: data,
            updated_at: Some(updated_at.to_string()),
            checksum: Some(checksum),
        }
    }

    // --- Testy resolve_secret ---

    #[test]
    fn resolve_secret_uses_default_when_none_or_empty() {
        assert_eq!(resolve_secret(None), DEFAULT_CHECKSUM_SECRET);
        assert_eq!(resolve_secret(Some(String::new())), DEFAULT_CHECKSUM_SECRET);
        assert_eq!(
            resolve_secret(Some("custom-secret".to_string())),
            "custom-secret"
        );
    }

    // --- Testy canonical_stringify ---

    #[test]
    fn canonical_stringify_sorts_keys_recursively() {
        let obj_a = json!({
            "z": 1,
            "a": { "d": true, "b": [3, { "y": "hello", "x": null }] }
        });
        let obj_b = json!({
            "a": { "b": [3, { "x": null, "y": "hello" }], "d": true },
            "z": 1
        });

        let str_a = canonical_stringify(&obj_a);
        let str_b = canonical_stringify(&obj_b);

        assert_eq!(str_a, str_b);
        assert_eq!(
            str_a,
            r#"{"a":{"b":[3,{"x":null,"y":"hello"}],"d":true},"z":1}"#
        );
    }

    // --- Testy sum kontrolnych (HMAC-SHA256) ---

    #[test]
    fn checksum_is_invariant_to_json_key_order() {
        let data_1 = json!({ "money": 500, "day": 4, "meta": { "b": 2, "a": 1 } });
        let data_2 = json!({ "meta": { "a": 1, "b": 2 }, "day": 4, "money": 500 });

        let sum_1 = calculate_save_checksum(1, &data_1, "2026-12-10T12:00:00Z", "secret");
        let sum_2 = calculate_save_checksum(1, &data_2, "2026-12-10T12:00:00Z", "secret");

        assert_eq!(sum_1.len(), 64);
        assert_eq!(sum_1, sum_2);
    }

    #[test]
    fn verify_save_checksum_accepts_valid_and_empty_slots() {
        let empty = sample_empty_slot(1);
        assert!(verify_save_checksum(&empty, "any-secret"));

        let valid = sample_signed_slot(
            2,
            json!({ "day": 3, "money": 150 }),
            "2026-12-10T15:30:00Z",
            "top-secret",
        );
        assert!(verify_save_checksum(&valid, "top-secret"));
    }

    #[test]
    fn verify_save_checksum_rejects_tampering_and_malformed_hashes() {
        let mut slot = sample_signed_slot(
            1,
            json!({ "day": 2, "money": 100 }),
            "2026-12-10T15:30:00Z",
            "secret-key",
        );

        // Zły klucz
        assert!(!verify_save_checksum(&slot, "wrong-key"));

        // Zmodyfikowane dane po podpisaniu
        slot.save_data = json!({ "day": 2, "money": 999999 });
        assert!(!verify_save_checksum(&slot, "secret-key"));

        // Przywrócenie danych, ale nieprawidłowa długość sumy
        slot.save_data = json!({ "day": 2, "money": 100 });
        slot.checksum = Some("abcd1234".to_string());
        assert!(!verify_save_checksum(&slot, "secret-key"));

        // 64 znaki, ale niebędące poprawnym hexem
        slot.checksum = Some("z".repeat(64));
        assert!(!verify_save_checksum(&slot, "secret-key"));

        // Brak sumy przy obecnym updated_at
        slot.checksum = None;
        assert!(!verify_save_checksum(&slot, "secret-key"));

        // Obecna suma przy braku updated_at
        slot.updated_at = None;
        slot.checksum = Some("a".repeat(64));
        assert!(!verify_save_checksum(&slot, "secret-key"));
    }

    // --- Testy validate_saves_invariants ---

    #[test]
    fn validate_saves_invariants_checks_all_constraints() {
        // Pusty wektor
        assert_eq!(
            validate_saves_invariants(&[]),
            Err("Plik zapisów nie może być pusty")
        );

        // Poprawny zestaw slotów
        let valid_saves = vec![
            sample_empty_slot(1),
            sample_signed_slot(2, json!({ "day": 5 }), "2026-12-10T10:00:00Z", "sec"),
        ];
        assert!(validate_saves_invariants(&valid_saves).is_ok());

        // Zduplikowane slot_id
        let dup_saves = vec![sample_empty_slot(1), sample_empty_slot(1)];
        assert_eq!(
            validate_saves_invariants(&dup_saves),
            Err("Naruszenie spójności: zduplikowane slot_id")
        );

        // save_data nie jest obiektem JSON
        let non_object = vec![SaveSlot {
            slot_id: 1,
            save_data: json!(["not", "an", "object"]),
            updated_at: None,
            checksum: None,
        }];
        assert_eq!(
            validate_saves_invariants(&non_object),
            Err("Naruszenie spójności: save_data musi być obiektem JSON")
        );

        // Niespójny stan updated_at i checksum
        let inconsistent = vec![SaveSlot {
            slot_id: 1,
            save_data: json!({}),
            updated_at: Some("2026-12-10T10:00:00Z".to_string()),
            checksum: None,
        }];
        assert_eq!(
            validate_saves_invariants(&inconsistent),
            Err("Naruszenie spójności: niespójny stan updated_at i checksum")
        );
    }
}

#[cfg(all(test, target_arch = "wasm32"))]
mod wasm_tests {
    use super::*;
    use serde_json::json;
    use wasm_bindgen_test::*;

    fn initial_saves_json() -> String {
        let checksum = calculate_save_checksum(
            1,
            &json!({ "day": 3, "money": 250 }),
            "2026-12-10T10:00:00Z",
            DEFAULT_CHECKSUM_SECRET,
        );
        let saves = vec![
            SaveSlot {
                slot_id: 1,
                save_data: json!({ "day": 3, "money": 250 }),
                updated_at: Some("2026-12-10T10:00:00Z".to_string()),
                checksum: Some(checksum),
            },
            SaveSlot {
                slot_id: 2,
                save_data: json!({ "day": 1, "money": 0, "unlocked_tools": [] }),
                updated_at: None,
                checksum: None,
            },
        ];
        serde_json::to_string(&saves).unwrap()
    }

    #[wasm_bindgen_test]
    fn wasm_verify_all_saves_flags_tampered_slot() {
        let mut saves: Vec<SaveSlot> = serde_json::from_str(&initial_saves_json()).unwrap();
        saves[0].save_data = json!({ "day": 99, "money": 99999 });
        let tampered_json = serde_json::to_string(&saves).unwrap();

        let res = verify_all_saves(&tampered_json, None).unwrap();
        let parsed: Value = serde_wasm_bindgen::from_value(res).unwrap();

        assert_eq!(parsed[0]["is_valid"], json!(false));
        assert_eq!(parsed[1]["is_valid"], json!(true));
    }

    #[wasm_bindgen_test]
    fn wasm_get_verified_slot_handles_ok_404_and_422() {
        let json_str = initial_saves_json();

        // 200 OK
        let ok_res = get_verified_slot(&json_str, 1, None).unwrap();
        let ok_val: Value = serde_wasm_bindgen::from_value(ok_res).unwrap();
        assert_eq!(ok_val["is_valid"], json!(true));
        assert_eq!(ok_val["slot_id"], json!(1));

        // 404 Not Found
        let err_404 = get_verified_slot(&json_str, 99, None).unwrap_err();
        let val_404: Value = serde_wasm_bindgen::from_value(err_404).unwrap();
        assert_eq!(val_404["status"], json!(404));

        // 422 Unprocessable Entity (zły sekret -> niezgodna suma)
        let err_422 = get_verified_slot(&json_str, 1, Some("bad-secret".into())).unwrap_err();
        let val_422: Value = serde_wasm_bindgen::from_value(err_422).unwrap();
        assert_eq!(val_422["status"], json!(422));
        assert_eq!(val_422["body"]["is_valid"], json!(false));
    }

    #[wasm_bindgen_test]
    fn wasm_create_and_delete_save_lifecycle() {
        let json_str = initial_saves_json();
        let new_data = serde_wasm_bindgen::to_value(&json!({ "day": 7, "money": 1200 })).unwrap();

        // Utworzenie zapisu na slocie 2
        let create_res =
            create_new_save(&json_str, 2, new_data, "2026-12-10T18:00:00Z", None).unwrap();
        let create_val: Value = serde_wasm_bindgen::from_value(create_res).unwrap();

        assert_eq!(create_val["response"]["is_valid"], json!(true));
        assert_eq!(create_val["response"]["save_data"]["day"], json!(7));

        let updated_json = create_val["updated_saves_json"].as_str().unwrap();

        // Usunięcie zapisu ze slotu 2
        let delete_res = delete_save(updated_json, 2).unwrap();
        let delete_val: Value = serde_wasm_bindgen::from_value(delete_res).unwrap();

        assert_eq!(delete_val["response"]["slot"]["save_data"]["day"], json!(1));
        assert!(delete_val["response"]["slot"]["checksum"].is_null());
    }

    #[wasm_bindgen_test]
    fn wasm_create_new_save_rejects_invalid_input() {
        let json_str = initial_saves_json();
        let invalid_data = serde_wasm_bindgen::to_value(&json!([1, 2, 3])).unwrap();

        let err = create_new_save(&json_str, 1, invalid_data, "2026-12-10T18:00:00Z", None)
            .unwrap_err();
        let val: Value = serde_wasm_bindgen::from_value(err).unwrap();
        assert_eq!(val["status"], json!(400));

        // Pusty timestamp
        let valid_data = serde_wasm_bindgen::to_value(&json!({ "day": 2 })).unwrap();
        let err_ts = create_new_save(&json_str, 1, valid_data, "   ", None).unwrap_err();
        let val_ts: Value = serde_wasm_bindgen::from_value(err_ts).unwrap();
        assert_eq!(val_ts["status"], json!(400));
    }
}
