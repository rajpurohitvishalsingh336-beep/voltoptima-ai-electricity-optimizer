import io
import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.ml_models.ml_pipeline import ElectricityMLEngine
from app.services.ai_service import OpenAIService
from app.services.bill_extractor import BillExtractor
from app.services.ml_forecaster import MLForecaster

client = TestClient(app)


# ------------------------------------------------------------------------------
# 1. Authentication & Security Guardrail Tests
# ------------------------------------------------------------------------------
def test_health_and_root_endpoints():
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert "VoltOptima" in r_root.json()["message"]

    r_health = client.get("/health")
    assert r_health.status_code == 200
    data = r_health.json()
    assert data["status"] == "healthy"
    assert data["ml_dsa_engine_ready"] is True


def test_reject_forged_or_spoofed_bearer_tokens():
    # Spoofed legacy 'household:<email>' bearer token must be rejected with 401
    r1 = client.get(
        "/api/v1/bills",
        headers={"Authorization": "Bearer household:victim@example.com"},
    )
    assert r1.status_code == 401

    # Malformed token must be rejected with 401
    r2 = client.get(
        "/api/v1/analytics/overview",
        headers={"Authorization": "Bearer invalid.token"},
    )
    assert r2.status_code == 401


def test_demo_sandbox_access_isolated():
    r = client.get(
        "/api/v1/bills",
        headers={"Authorization": "Bearer demo-token"},
    )
    assert r.status_code == 200
    bills = r.json()
    assert isinstance(bills, list)
    assert len(bills) >= 1


# ------------------------------------------------------------------------------
# 2. OpenAI Responses API & PII Stripping Tests (Mocked)
# ------------------------------------------------------------------------------
def test_openai_service_pii_sanitization():
    raw_context = {
        "email": "private.user@gmail.com",
        "token": "secret-jwt-token",
        "consumer_service_number": "10239847582",
        "units_consumed": 300.0,
        "note": "Contact private.user@gmail.com regarding meter",
    }
    cleaned = OpenAIService.sanitize_data(raw_context)
    assert "email" not in cleaned
    assert "token" not in cleaned
    assert "consumer_service_number" not in cleaned
    assert cleaned["masked_service_number"] == "1023****582"
    assert "private.user@gmail.com" not in cleaned["note"]
    assert "[REDACTED_EMAIL]" in cleaned["note"]


def test_post_api_chat_with_mocked_responses_api(monkeypatch):
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test-mock-key-123")

    fake_response = SimpleNamespace(
        id="resp_test_001",
        output_text="Based on your APSPDCL bill of 300 kWh, your AC accounts for 156.6 kWh.",
    )
    mock_client = MagicMock()
    mock_client.responses.create.return_value = fake_response

    with patch("app.services.ai_service.OpenAI", return_value=mock_client):
        res = client.post(
            "/api/chat",
            json={"query": "Which appliance consumes the most electricity?", "history": []},
            headers={"Authorization": "Bearer demo-token"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["is_fallback"] is False
    assert "OpenAI Responses API" in body["ai_engine"]
    assert "300 kWh" in body["content"]

    # Confirm Responses API was invoked and raw consumer service number was redacted
    mock_client.responses.create.assert_called_once()
    call_kwargs = mock_client.responses.create.call_args.kwargs
    serialized_input = json.dumps(call_kwargs["input"])
    assert "10239847582" not in serialized_input
    assert "1023****582" in serialized_input


def test_post_api_chat_fallback_on_openai_timeout(monkeypatch):
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test-mock-key-123")

    mock_client = MagicMock()
    mock_client.responses.create.side_effect = TimeoutError("Simulated timeout")

    with patch("app.services.ai_service.OpenAI", return_value=mock_client):
        res = client.post(
            "/api/v1/chat/query",
            json={"query": "Compare my last three electricity bills.", "history": []},
            headers={"Authorization": "Bearer demo-token"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["is_fallback"] is True
    assert "Comparison of Your Last" in body["content"]


def test_chat_empty_query_validation():
    res = client.post(
        "/api/chat",
        json={"query": "   "},
        headers={"Authorization": "Bearer demo-token"},
    )
    assert res.status_code == 422


# ------------------------------------------------------------------------------
# 3. Bill OCR, File Validation & APERC Tariff Verification Tests
# ------------------------------------------------------------------------------
def test_bill_upload_validation_and_mocked_vision_ocr(monkeypatch):
    # Reject invalid extension
    bad_ext = client.post(
        "/api/v1/bills/upload",
        files={"file": ("bill.txt", b"hello", "text/plain")},
        headers={"Authorization": "Bearer demo-token"},
    )
    assert bad_ext.status_code == 400

    # Reject spoofed magic bytes (.png extension with text payload)
    bad_sig = client.post(
        "/api/v1/bills/upload",
        files={"file": ("fake.png", b"NOT_A_PNG", "image/png")},
        headers={"Authorization": "Bearer demo-token"},
    )
    assert bad_sig.status_code == 400

    # Valid PNG header + mocked OpenAI Responses Vision OCR
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test-mock-key-123")
    ocr_json = json.dumps(
        {
            "discom_name": "APEPDCL",
            "consumer_service_number": "99887766554",
            "bill_month": 10,
            "bill_year": 2026,
            "previous_reading": 1200,
            "current_reading": 1450,
            "units_consumed": 250,
            "sanctioned_load_kw": 2.0,
            "fixed_charges": 65.0,
            "energy_charges": 1235.75,
            "electricity_duty": 15.0,
            "fuel_surcharge_fac": 62.5,
            "subsidies": 0.0,
            "arrears": 0.0,
            "total_amount": 1378.25,
            "due_date": "15/11/2026",
            "raw_text_summary": "APEPDCL bill 250 units",
        }
    )
    mock_client = MagicMock()
    mock_client.responses.create.side_effect = [
        SimpleNamespace(id="resp_ocr", output_text=ocr_json),
        SimpleNamespace(id="resp_expl", output_text="APEPDCL bill audited against APERC slabs."),
    ]

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDRfake_image_bytes"
    with patch("app.services.ai_service.OpenAI", return_value=mock_client):
        ok_res = client.post(
            "/api/v1/bills/upload",
            files={"file": ("apepdcl_bill.png", png_bytes, "image/png")},
            headers={"Authorization": "Bearer demo-token"},
        )

    assert ok_res.status_code == 200
    data = ok_res.json()
    assert data["discom_identified"] == "APEPDCL"
    assert data["masked_service_number"] == "9988****554"
    assert data["extracted_data"]["units_consumed"] == 250.0
    assert data["tariff_comparison"]["calculated_ap_bill"] == 1378.25
    assert "openai_vision_image" in data["ocr_method"]


def test_pdf_text_extraction_parse():
    sample_text = (
        "APCPDCL Domestic LT Category I(A)\n"
        "Service No: 4050123456\n"
        "Previous Reading: 1000\n"
        "Current Reading: 1150\n"
        "Units Consumed: 150\n"
        "Energy Charges: 567.00\n"
        "Customer Charges: 55.00\n"
        "Total Payable: 668.50\n"
        "Due Date: 15/12/2026"
    )
    parsed = BillExtractor.parse_bill_text(sample_text)
    assert parsed["discom_name"] == "APCPDCL"
    assert parsed["masked_service_number"] == "4050***456"
    assert parsed["units_consumed"] == 150.0
    assert parsed["total_amount"] == 668.50


# ------------------------------------------------------------------------------
# 4. Honest ML Behavior & Core API Endpoints Integration Tests
# ------------------------------------------------------------------------------
def test_ml_honesty_with_insufficient_history():
    few_bills = [{"bill_month": 10, "bill_year": 2026, "units_consumed": 210.0, "total_amount": 1200.0}]
    rf_pipe = ElectricityMLEngine.train_and_forecast_random_forest(few_bills, [])
    assert rf_pipe["status"] == "insufficient_data"
    assert rf_pipe["is_ml_trained"] is False
    assert rf_pipe["evaluation_metrics"]["mae"] is None
    assert rf_pipe["evaluation_metrics"]["r2_score"] is None

    fc = MLForecaster.forecast_next_month(few_bills, provider_name="APSPDCL")
    assert fc["is_ml_trained"] is False
    assert fc["eval_mae"] is None
    assert fc["eval_rmse"] is None


def test_all_core_dashboard_endpoints_with_demo_sandbox():
    headers = {"Authorization": "Bearer demo-token"}

    assert client.get("/api/v1/analytics/overview", headers=headers).status_code == 200
    assert client.get("/api/v1/forecasting/predict", headers=headers).status_code == 200
    assert client.get("/api/v1/appliances", headers=headers).status_code == 200
    assert client.get("/api/v1/appliances/reconciliation", headers=headers).status_code == 200
    assert client.get("/api/v1/optimization/ml-analysis?include_ai=false", headers=headers).status_code == 200
    assert client.post("/api/v1/optimization/generate-plans?include_ai=false", headers=headers).status_code == 200
    assert client.get("/api/v1/recommendations", headers=headers).status_code == 200
    assert client.get("/api/v1/environmental/impact", headers=headers).status_code == 200
    assert client.get("/api/v1/community/stats", headers=headers).status_code == 200
    assert client.get("/api/v1/community/challenges", headers=headers).status_code == 200
    assert client.get("/api/v1/household", headers=headers).status_code == 200
    assert client.get("/api/v1/bills/b4444444-4444-4444-4444-444444444444/intelligence", headers=headers).status_code == 200
    assert client.get("/api/v1/reports/summary", headers=headers).status_code == 200

    sim_res = client.post(
        "/api/v1/simulator/simulate",
        headers=headers,
        json={
            "provider_name": "APSPDCL",
            "sanctioned_load_kw": 2.0,
            "adjustments": [
                {
                    "name": "1.5 Ton AC",
                    "category": "air_conditioner",
                    "rated_wattage": 1450,
                    "original_daily_hours": 6.0,
                    "new_daily_hours": 4.0,
                    "days_used_per_month": 30,
                    "quantity": 1,
                    "duty_cycle": 0.6,
                }
            ],
        },
    )
    assert sim_res.status_code == 200
    assert sim_res.json()["money_saved_monthly"] > 0


# ------------------------------------------------------------------------------
# 5. OpenAI Error Handling (RateLimit, Auth, Connection) & AI Modules Tests
# ------------------------------------------------------------------------------
def test_openai_error_handling_variants(monkeypatch):
    from openai import APIConnectionError, AuthenticationError, RateLimitError

    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test-mock-key-123")
    req = MagicMock()

    for exc_cls, expected_reason in [
        (RateLimitError("rate limit", response=MagicMock(status_code=429), body=None), "rate_limit"),
        (AuthenticationError("bad key", response=MagicMock(status_code=401), body=None), "auth_error"),
        (APIConnectionError(request=req), "api_error"),
    ]:
        mock_client = MagicMock()
        mock_client.responses.create.side_effect = exc_cls
        with patch("app.services.ai_service.OpenAI", return_value=mock_client):
            res = OpenAIService.invoke_responses("sys", "hello")
        assert res["ok"] is False
        assert res["reason"] == expected_reason


def test_ai_bill_intelligence_and_recommendations_endpoints(monkeypatch):
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test-mock-key-123")
    mock_client = MagicMock()
    mock_client.responses.create.side_effect = [
        SimpleNamespace(id="resp_bi", output_text="Your November 2026 APSPDCL bill of 300 kWh totals ₹2006.75."),
        SimpleNamespace(id="resp_rec", output_text="1. Reduce AC runtime by 1.5h/day. 2. Turn off geyser promptly."),
    ]
    headers = {"Authorization": "Bearer demo-token"}
    with patch("app.services.ai_service.OpenAI", return_value=mock_client):
        bi = client.get("/api/v1/bills/b4444444-4444-4444-4444-444444444444/intelligence", headers=headers)
        rec = client.get("/api/v1/recommendations/ai-insights", headers=headers)

    assert bi.status_code == 200
    assert bi.json()["ai_powered"] is True
    assert "300 kWh" in bi.json()["ai_explanation"]

    assert rec.status_code == 200
    assert rec.json()["ai_powered"] is True
    assert "AC runtime" in rec.json()["summary"]


# ------------------------------------------------------------------------------
# 6. Multi-User JWT Isolation Tests (Mocked Supabase Auth + RLS Scoping)
# ------------------------------------------------------------------------------
def test_multi_user_jwt_isolation():
    user_a_id = "11111111-aaaa-bbbb-cccc-111111111111"
    user_b_id = "22222222-aaaa-bbbb-cccc-222222222222"

    def make_fake_supabase(token: str):
        uid = user_a_id if token == "aaa.bbb.ccc" else user_b_id
        email = "usera@example.com" if token == "aaa.bbb.ccc" else "userb@example.com"

        fake_client = MagicMock()
        fake_client.auth.get_user.return_value = SimpleNamespace(
            user=SimpleNamespace(id=uid, email=email, user_metadata={"full_name": email.split("@")[0]})
        )
        # Simulate RLS-enforced table returning ONLY rows matching the verified user_id
        table_mock = MagicMock()
        table_mock.select.return_value = table_mock
        table_mock.eq.return_value = table_mock
        table_mock.order.return_value = table_mock
        table_mock.limit.return_value = table_mock
        table_mock.execute.return_value = SimpleNamespace(
            data=[
                {
                    "id": f"bill-{uid[:4]}",
                    "user_id": uid,
                    "bill_month": 11,
                    "bill_year": 2026,
                    "units_consumed": 180.0 if uid == user_a_id else 410.0,
                    "total_amount": 900.0 if uid == user_a_id else 2900.0,
                }
            ]
        )
        fake_client.table.return_value = table_mock
        return fake_client

    with patch("app.core.supabase_client.get_supabase_client", side_effect=make_fake_supabase), patch(
        "app.core.data_repo.get_supabase_client", side_effect=make_fake_supabase
    ):
        res_a = client.get("/api/v1/bills", headers={"Authorization": "Bearer aaa.bbb.ccc"})
        res_b = client.get("/api/v1/bills", headers={"Authorization": "Bearer ddd.eee.fff"})

    assert res_a.status_code == 200
    assert res_b.status_code == 200
    assert res_a.json()[0]["user_id"] == user_a_id
    assert res_b.json()[0]["user_id"] == user_b_id
    assert res_a.json()[0]["units_consumed"] != res_b.json()[0]["units_consumed"]


# ------------------------------------------------------------------------------
# 7. Real Historical Time-Series ML Validation (Out-of-Sample Holdout)
# ------------------------------------------------------------------------------
def test_ml_12_month_chronological_holdout_and_seasonal():
    yearly_bills = [
        {"bill_month": 1, "bill_year": 2026, "units_consumed": 165.0, "total_amount": 760.0},
        {"bill_month": 2, "bill_year": 2026, "units_consumed": 175.0, "total_amount": 825.0},
        {"bill_month": 3, "bill_year": 2026, "units_consumed": 230.0, "total_amount": 1350.0},
        {"bill_month": 4, "bill_year": 2026, "units_consumed": 310.0, "total_amount": 2100.0},
        {"bill_month": 5, "bill_year": 2026, "units_consumed": 365.0, "total_amount": 2610.0},
        {"bill_month": 6, "bill_year": 2026, "units_consumed": 340.0, "total_amount": 2380.0},
        {"bill_month": 7, "bill_year": 2026, "units_consumed": 255.0, "total_amount": 1590.0},
        {"bill_month": 8, "bill_year": 2026, "units_consumed": 240.0, "total_amount": 1453.0},
        {"bill_month": 9, "bill_year": 2026, "units_consumed": 225.0, "total_amount": 1300.0},
        {"bill_month": 10, "bill_year": 2026, "units_consumed": 215.0, "total_amount": 1226.0},
        {"bill_month": 11, "bill_year": 2026, "units_consumed": 185.0, "total_amount": 920.0},
        {"bill_month": 12, "bill_year": 2026, "units_consumed": 170.0, "total_amount": 790.0},
    ]

    rf_res = ElectricityMLEngine.train_and_forecast_random_forest(yearly_bills, [])
    assert rf_res["is_ml_trained"] is True
    assert rf_res["evaluation_mode"] == "out_of_sample_chronological_holdout"
    assert rf_res["evaluation_metrics"]["mae"] is not None
    assert rf_res["evaluation_metrics"]["rmse"] is not None

    fc = MLForecaster.forecast_next_month(yearly_bills, provider_name="APSPDCL")
    assert fc["is_ml_trained"] is True
    assert fc["evaluation_mode"] == "out_of_sample_chronological_holdout"
    assert fc["eval_mae"] is not None and fc["eval_rmse"] is not None

    seasonal = ElectricityMLEngine.analyze_seasonal_consumption(yearly_bills)
    assert seasonal["status"] == "completed"
    assert seasonal["peak_season"] == "Summer (Mar-Jun)"
    assert seasonal["seasonal_swing_percent"] > 50.0


def test_csv_missing_invalid_values_and_abnormal_ml_spike():
    from app.dataset_processing.csv_processor import DatasetProcessor

    # CSV with missing units, negative units, invalid month, and valid rows
    csv_bytes = (
        b"bill_year,bill_month,units_consumed,total_amount\n"
        b"2026,1,180,950\n"
        b"2026,2,,1000\n"
        b"2026,3,-50,400\n"
        b"2026,13,200,1100\n"
        b"2026,4,210,1150\n"
    )
    res = DatasetProcessor.process_consumption_csv(csv_bytes, "edge_cases.csv")
    assert res["valid"] is True
    assert res["valid_records_count"] == 2
    assert res["quarantined_records_count"] == 3

    # Abnormal consumption spike detection
    bills = [
        {"bill_month": 1, "bill_year": 2026, "units_consumed": 180.0, "total_amount": 950.0},
        {"bill_month": 2, "bill_year": 2026, "units_consumed": 185.0, "total_amount": 980.0},
        {"bill_month": 3, "bill_year": 2026, "units_consumed": 190.0, "total_amount": 1020.0},
        {"bill_month": 4, "bill_year": 2026, "units_consumed": 175.0, "total_amount": 910.0},
        {"bill_month": 5, "bill_year": 2026, "units_consumed": 790.0, "total_amount": 6800.0},
    ]
    iso = ElectricityMLEngine.detect_consumption_anomalies(bills)
    assert iso["status"] == "completed"
    assert iso["anomaly_count"] >= 1
    assert any(a["units_consumed"] == 790.0 for a in iso["anomalies"])


def test_csv_upload_populates_aperc_charges_and_environmental_impact():
    headers = {"Authorization": "Bearer demo-token"}
    csv_bytes = (
        b"bill_year,bill_month,units_consumed,total_amount,discom_name\n"
        b"2026,5,365,2610,APSPDCL\n"
        b"2026,6,340,2380,APSPDCL\n"
        b"2026,7,255,1590,APSPDCL\n"
    )
    up = client.post(
        "/api/v1/datasets/upload-consumption",
        headers=headers,
        files={"file": ("sample.csv", csv_bytes, "text/csv")},
    )
    assert up.status_code == 200
    assert up.json()["valid_records_count"] == 3

    bills = client.get("/api/v1/bills", headers=headers).json()
    july_bill = next(b for b in bills if b["bill_month"] == 7 and b["bill_year"] == 2026)
    assert july_bill["fixed_charges"] == 65.0
    assert july_bill["energy_charges"] > 0

    env = client.get("/api/v1/environmental/impact", headers=headers)
    assert env.status_code == 200
    assert env.json()["cumulative_units_saved_kwh"] > 0
    assert env.json()["co2_avoided_kg"] > 0


# ------------------------------------------------------------------------------
# 8. Local User ID Creation, Login & Multi-User Isolation Tests
# ------------------------------------------------------------------------------
def test_create_user_and_login_by_user_id_with_isolation():
    from app.core.local_auth import local_auth_store

    local_auth_store.reset_for_tests()

    # 1. Suggest & check User ID availability
    sug = client.get("/api/v1/auth/suggest-user-id?prefix=VOLT-AP")
    assert sug.status_code == 200
    assert sug.json()["user_id"].startswith("VOLT-AP-")

    chk = client.get("/api/v1/auth/check-user-id?user_id=ravi_ap01")
    assert chk.status_code == 200
    assert chk.json()["available"] is True

    # 2. Register User 1 with custom User ID and blank workspace (no auto-login token)
    reg1 = client.post(
        "/api/v1/auth/register",
        json={
            "user_id": "ravi_ap01",
            "full_name": "Ravi Kumar",
            "password": "secretPassword123",
            "electricity_provider": "APEPDCL",
            "starter_template": "blank",
        },
    )
    assert reg1.status_code == 201
    reg1_body = reg1.json()
    assert reg1_body["user_id"] == "ravi_ap01"
    assert "access_token" not in reg1_body

    # Duplicate User ID must return 409 Conflict
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "user_id": "ravi_ap01",
            "full_name": "Duplicate User",
            "password": "anotherPassword1",
        },
    )
    assert dup.status_code == 409

    # Wrong password rejected with 401
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"identifier": "ravi_ap01", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    # 3. Sign in explicitly using User ID
    login1 = client.post(
        "/api/v1/auth/login",
        json={"identifier": "ravi_ap01", "password": "secretPassword123"},
    )
    assert login1.status_code == 200
    token1 = login1.json()["access_token"]
    assert token1.startswith("vlocal.")

    # Tampered vlocal token must be rejected with 401
    tampered = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token1}tampered"},
    )
    assert tampered.status_code == 401

    # Valid /auth/me & empty isolated bills workspace for User 1
    me1 = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token1}"})
    assert me1.status_code == 200
    assert me1.json()["user_id"] == "ravi_ap01"
    assert me1.json()["electricity_provider"] == "APEPDCL"

    bills1 = client.get("/api/v1/bills", headers={"Authorization": f"Bearer {token1}"})
    assert bills1.status_code == 200
    assert bills1.json() == []

    # 4. Register User 2 with auto-generated ID and sample pack -> isolated from User 1
    reg2 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Sita Devi",
            "password": "sitaPassword123",
            "electricity_provider": "APCPDCL",
            "starter_template": "ap_sample",
        },
    )
    assert reg2.status_code == 201
    uid2 = reg2.json()["user_id"]
    assert uid2.startswith("VOLT-AP-")

    login2 = client.post(
        "/api/v1/auth/login",
        json={"identifier": uid2, "password": "sitaPassword123"},
    )
    assert login2.status_code == 200
    token2 = login2.json()["access_token"]

    bills2 = client.get("/api/v1/bills", headers={"Authorization": f"Bearer {token2}"}).json()
    expected_count = len(bills2)
    assert expected_count >= 4
    # User 1 still has 0 bills and cannot delete User 2's bill
    del_attempt = client.delete(
        f"/api/v1/bills/{bills2[0]['id']}",
        headers={"Authorization": f"Bearer {token1}"},
    )
    assert del_attempt.status_code == 200
    assert len(client.get("/api/v1/bills", headers={"Authorization": f"Bearer {token2}"}).json()) == expected_count


def test_bundled_project_sample_datasets_validate_cleanly():
    from pathlib import Path
    from app.dataset_processing.csv_processor import DatasetProcessor

    sample_dir = Path(__file__).resolve().parents[2] / "sample_data"
    consumption_files = [
        ("ap_household_consumption.csv", 12),
        ("apcpdcl_high_load_anomaly_2025_2026.csv", 18),
        ("apepdcl_budget_household_2026.csv", 12),
    ]
    for fname, expected_rows in consumption_files:
        raw = (sample_dir / fname).read_bytes()
        res = DatasetProcessor.process_consumption_csv(raw, fname)
        assert res["valid"] is True
        assert res["valid_records_count"] == expected_rows
        assert res["quarantined_records_count"] == 0
        assert res["data_quality_report"]["completeness_score"] == 100.0

    # Confirm the 18-month high-load APCPDCL dataset triggers ML holdout & detects the 685 kWh spike
    apcpdcl_records = DatasetProcessor.process_consumption_csv(
        (sample_dir / "apcpdcl_high_load_anomaly_2025_2026.csv").read_bytes(),
        "apcpdcl_high_load_anomaly_2025_2026.csv",
    )["records"]
    rf = ElectricityMLEngine.train_and_forecast_random_forest(apcpdcl_records, [])
    assert rf["is_ml_trained"] is True
    assert rf["evaluation_mode"] == "out_of_sample_chronological_holdout"
    iso = ElectricityMLEngine.detect_consumption_anomalies(apcpdcl_records)
    assert iso["anomaly_count"] >= 1
    assert any(a["units_consumed"] == 685.0 for a in iso["anomalies"])

    for app_fname, expected_apps in [
        ("ap_household_appliances.csv", 5),
        ("ap_high_load_villa_appliances.csv", 7),
    ]:
        res = DatasetProcessor.process_appliance_csv((sample_dir / app_fname).read_bytes(), app_fname)
        assert res["valid"] is True
        assert res["total_appliances"] == expected_apps
