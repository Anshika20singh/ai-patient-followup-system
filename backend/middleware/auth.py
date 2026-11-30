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
    return {"uid": decoded["uid"], "email": decoded.get("email"), "name": decoded.get("name", "Clinical Staff")}
