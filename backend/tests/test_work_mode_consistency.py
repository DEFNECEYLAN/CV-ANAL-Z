from uuid import uuid4
import pytest
from pydantic import ValidationError
from app.main import JobBody,JobUpdateBody


@pytest.mark.parametrize("model",[JobBody,JobUpdateBody])
@pytest.mark.parametrize("location,mode",[("Uzaktan","hybrid"),("remote","onsite"),(" HİBRİT ","remote"),("Hibrit","onsite")])
def test_standalone_mode_location_cannot_contradict_structured_mode(model,location,mode):
    extra={"status":"published","expected_version":2,"reason":"Çalışma biçimi kontrolü."} if model is JobUpdateBody else {}
    with pytest.raises(ValidationError,match="Konum ve çalışma biçimi çelişiyor"):
        model(title="Frontend Geliştirici",department="Ürün",level="Junior",location=location,work_mode=mode,request_id=uuid4(),**extra)


@pytest.mark.parametrize("location,mode,expected",[("Uzaktan","remote","Uzaktan"),("Hibrit","hybrid","Hibrit"),("Uzaktan","unspecified","Uzaktan"),("Ankara / Hibrit","remote","Ankara"),("İstanbul","hybrid","İstanbul")])
def test_real_cities_and_compatible_or_legacy_mode_locations_remain_valid(location,mode,expected):
    result=JobBody(title="Frontend Geliştirici",department="Ürün",level="Junior",location=location,work_mode=mode,request_id=uuid4())
    assert result.location==expected
