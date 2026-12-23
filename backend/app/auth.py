import hashlib
import hmac
import secrets


PBKDF2_ITERATIONS = 100_000
PBKDF2_PREFIX = "pbkdf2_sha256$"


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ITERATIONS
    )
    return f"{PBKDF2_PREFIX}{PBKDF2_ITERATIONS}${salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not stored:
        return False
    if stored.startswith(PBKDF2_PREFIX):
        _, iterations, salt, digest = stored.split("$", 3)
        computed = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iterations),
        )
        return hmac.compare_digest(computed.hex(), digest)
    # Backward compatibility: legacy plaintext password_hash.
    return hmac.compare_digest(stored.encode("utf-8"), password.encode("utf-8"))
