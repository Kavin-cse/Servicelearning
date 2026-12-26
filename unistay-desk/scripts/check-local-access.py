#!/usr/bin/env python3
"""Interactive read/denial checks against disposable local Supabase only."""
import getpass
import json
import urllib.error
import urllib.request

BASE_URL = "http://127.0.0.1:54321"


def request(path, key, token=None, payload=None):
    headers = {"apikey": key, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(BASE_URL + path, data=data, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        try:
            body = json.load(error)
        except (ValueError, UnicodeDecodeError):
            body = {}
        return error.code, body


def denied(status, body):
    return status in (401, 403) or (status == 200 and body == [])


def main():
    print("Local Supabase only. Use fictitious records and a dedicated test account.")
    key = getpass.getpass("Local publishable/anon key (hidden): ")
    for path in ("/rest/v1/residents?select=id", "/rest/v1/resident_identity_secrets?select=resident_id"):
        status, body = request(path, key)
        assert denied(status, body), "Anonymous private-data denial failed"
    status, body = request("/rest/v1/rpc/public_vacancies", key, payload={})
    assert status == 200 and isinstance(body, list), "Anonymous aggregate call failed"
    print("PASS: anonymous private-table denial and vacancy RPC")

    mode = input("Account test: enter warden or admin-aal1: ").strip()
    assert mode in ("warden", "admin-aal1"), "Choose a supported test mode"
    email = input("Test staff email: ").strip()
    password = getpass.getpass("Password (hidden): ")
    status, session = request("/auth/v1/token?grant_type=password", key,
                              payload={"email": email, "password": password})
    password = None
    assert status == 200 and session.get("access_token"), "Password sign-in failed"
    token = session["access_token"]
    status, context = request("/rest/v1/rpc/staff_access_context", key, token, {})
    assert status == 200 and len(context) == 1 and context[0]["enabled"], "Enabled staff context required"
    assert context[0]["aal"] == "aal1", "This test must start with password-only AAL1"
    expected_role = "admin" if mode == "admin-aal1" else "warden"
    assert context[0]["role"] == expected_role, "Wrong account role"

    # An impossible staff UUID ensures no account changes even if a permission bug exists.
    status, body = request("/rest/v1/rpc/set_warden_enabled", key, token,
                           {"p_user_id": "00000000-0000-0000-0000-000000000000", "p_enabled": False})
    assert status in (401, 403) and body.get("code") == "42501", "Admin RPC was not denied by authorization"
    if mode == "admin-aal1":
        assert context[0]["requires_mfa"], "Enroll/verify admin TOTP in the app before this test"
        status, body = request("/rest/v1/residents?select=id", key, token)
        assert denied(status, body), "AAL1 admin could read private data"
        print("PASS: password-only admin denied private data and admin RPC")
    else:
        status, body = request("/rest/v1/residents?select=id", key, token)
        assert status == 200 and isinstance(body, list) and len(body) > 0, "Create a fictitious resident first"
        print("PASS: enabled warden reads residents but cannot call admin RPC")
        input("In a separate admin browser, disable this test warden. Then press Enter: ")
        status, body = request("/rest/v1/residents?select=id", key, token)
        assert denied(status, body), "Previously issued warden token retained private access"
        print("PASS: the original access token loses private-data access after disable")
        print("Re-enable the test warden from the admin browser when finished.")
    print("No keys, tokens, passwords or resident rows were printed. Storage/TOTP verification flows remain separate tests.")


if __name__ == "__main__":
    try:
        main()
    except (AssertionError, urllib.error.URLError, KeyError, ValueError) as error:
        # HTTP response bodies may contain user data; never print them.
        print("FAIL: " + (str(error) if isinstance(error, AssertionError) else "Local connection or response failed"))
        raise SystemExit(1)
