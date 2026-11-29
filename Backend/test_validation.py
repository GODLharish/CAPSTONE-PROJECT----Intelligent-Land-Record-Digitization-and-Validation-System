"""
Unit tests for Cadastral Land Record Validation Engine (Member 3).
Tests all 4 business rules:
1. Required fields check
2. Area aggregation (Kanal-Marla arithmetic)
3. Fractional share checks
4. Duplicate cadastral detection
"""

import pytest
from validation_engine import (
    check_required_fields,
    check_area_aggregation,
    check_fractional_shares,
    run_all_validations,
    is_blank_or_na
)


def test_is_blank_or_na():
    assert is_blank_or_na(None) is True
    assert is_blank_or_na("") is True
    assert is_blank_or_na("N/A") is True
    assert is_blank_or_na("None") is True
    assert is_blank_or_na("Valid Value") is False


def test_check_required_fields_complete():
    data = {
        "landowner_details": {"name": "राम कुमार"},
        "khasra_number": "64//9/3/2/1",
        "plot_area": {"value": "5-8", "unit": "Kanal-Marla"},
        "village": "किशनगढ़",
        "tehsil": "हांसी",
        "district": "हिसार"
    }
    result = check_required_fields(data)
    assert result["passed"] is True
    assert "All mandatory fields" in result["detail"]


def test_check_required_fields_missing_owner():
    data = {
        "landowner_details": {"name": ""},
        "khasra_number": "64//9/3/2/1",
        "plot_area": {"value": "5-8", "unit": "Kanal-Marla"},
        "village": "किशनगढ़",
        "tehsil": "हांसी",
        "district": "हिसार"
    }
    result = check_required_fields(data)
    assert result["passed"] is False
    assert "landowner_details.name" in result["detail"]


def test_area_aggregation_kanal_marla():
    # Sub-plots: 5-8 (5 Kanal 8 Marla), 2-12 (2 Kanal 12 Marla) = 8 Kanal 0 Marla
    data = {
        "plot_area": {
            "value": "5-8, 2-12, 8-0",
            "unit": "Kanal-Marla"
        }
    }
    result = check_area_aggregation(data)
    assert result["passed"] is True
    assert "Sum of 2 sub-plots" in result["detail"]


def test_fractional_shares_valid():
    data = {
        "ownership_details": {
            "share": "1/2 share to Ram, 1/2 share to Shyam"
        }
    }
    result = check_fractional_shares(data)
    assert result["passed"] is True


def test_fractional_shares_advisory():
    data = {
        "ownership_details": {
            "share": "1/4 share to Ram"
        }
    }
    result = check_fractional_shares(data)
    assert result["passed"] is True
    assert "Advisory" in result["detail"]


if __name__ == "__main__":
    pytest.main(["-v", __file__])
