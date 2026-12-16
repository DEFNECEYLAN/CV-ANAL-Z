import pytest
from app.main import app
from app.database import get_db
from app.models import User
from app.password_policy import validate_new_password
from app.security import hash_password
from test_security import clients

@pytest.mark.parametrize("value",[
    "Short7!", "alllowercase7!", "ALLUPPERCASE7!", "NoDigitsHere!",
    "NoSymbolsHere77", "NoSymbols Here77", "Aa7!" + "x" * 125,
])
def test_new_password_rules_apply_on_server_without_echoing_credentials(clients,value):
    _,candidate,_=clients
    requests=[
        ("/auth/register",{"name":"Policy Candidate","email":"policy@example.com","password":value}),
        ("/account/password",{"current_password":"PrivateOldCredential","new_password":value}),
        ("/auth/password/reset",{"token":"T"*40,"new_password":value}),
    ]
    for path,body in requests:
        response=candidate.post(path,json=body)
        assert response.status_code==422
        assert value not in response.text
        assert "PrivateOldCredential" not in response.text
        assert all("input" not in error and "ctx" not in error for error in response.json()["detail"])

@pytest.mark.parametrize("value",["GoodPassword77!","Geçerli-Şifre77!","İıAa56789012.","Aa7!"+"x"*124])
def test_valid_passwords_and_turkish_letters_are_supported(value):
    assert validate_new_password(value)==value

def test_existing_passwords_can_still_log_in(clients):
    _,candidate,_=clients
    for db in app.dependency_overrides[get_db]():
        db.add(User(name="Legacy Owner",email="legacy@example.com",role="candidate",password_hash=hash_password("legacy-password")))
        db.commit()
    response=candidate.post("/auth/login",json={"email":"legacy@example.com","password":"legacy-password"})
    assert response.status_code==200
    assert response.json()["email"]=="legacy@example.com"
