from fastapi import Depends, Header, HTTPException, status


async def verified_user(authorization: str | None = Header(default=None)) -> dict:
    from main import verify_firebase_token

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        decoded = verify_firebase_token(token)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired authentication token")
    if not decoded.get("email_verified", False):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Verified email is required")
    firebase_claims = decoded.get("firebase") or {}
    return {
        "uid": decoded["uid"],
        "email": decoded.get("email"),
        "name": decoded.get("name", "Clinical Staff"),
        "provider": firebase_claims.get("sign_in_provider"),
    }


async def verified_staff_user(user: dict = Depends(verified_user)) -> dict:
    if user.get("provider") != "google.com":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Staff access required")
    return user


async def verified_patient_user(user: dict = Depends(verified_user)) -> dict:
    if user.get("provider") != "password":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Patient account required")
    return user
