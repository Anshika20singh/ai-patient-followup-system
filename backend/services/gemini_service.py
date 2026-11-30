import httpx

MEDICAL_DISCLAIMER = (
    "This information is for general education and care coordination only. "
    "It is not a diagnosis or prescription. Do not change medicine doses or stop medicines "
    "without contacting a qualified healthcare professional."
)


async def answer_assistance(api_key: str, model: str, question: str, patient_context: dict) -> str:
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    safe_context = {
        "patient": {
            "age": patient_context.get("age"),
            "gender": patient_context.get("gender"),
            "medicalCondition": patient_context.get("medicalCondition"),
            "careSummary": patient_context.get("careSummary"),
        },
        "medicines": patient_context.get("medicines", []),
        "appointments": patient_context.get("appointments", []),
        "followups": patient_context.get("followups", []),
    }
    system = (
        "You are a safe patient-care assistant for clinical staff. "
        "Use only the supplied context. Never diagnose, prescribe, or recommend changing a dose. "
        "Do not provide emergency instructions as a substitute for care. "
        "Return concise, practical general guidance and clearly recommend clinician follow-up. "
        f"{MEDICAL_DISCLAIMER}"
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": question}]},
                     {"role": "user", "parts": [{"text": f"Approved context: {safe_context}"}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 700},
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(url, params={"key": api_key}, json=payload)
        response.raise_for_status()
        data = response.json()
    candidates = data.get("candidates", [])
    if not candidates:
        raise RuntimeError("Gemini returned no answer")
    parts = candidates[0].get("content", {}).get("parts", [])
    text = "".join(part.get("text", "") for part in parts).strip()
    if not text:
        raise RuntimeError("Gemini returned an empty answer")
    return f"{text}\n\n{MEDICAL_DISCLAIMER}"
