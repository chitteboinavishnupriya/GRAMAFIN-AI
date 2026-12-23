import os
import httpx

_HERE = os.path.dirname(os.path.abspath(__file__))


def _load_env():
    """Load backend/.env into os.environ without python-dotenv (no new deps)."""
    env_path = os.path.join(_HERE, "..", ".env")
    env_path = os.path.abspath(env_path)
    if not os.path.exists(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    except Exception:
        pass


_load_env()

LLM_API_KEY = os.environ.get("LLM_API_KEY", "")
LLM_BASE_URL = os.environ.get("LLM_BASE_URL", "https://api.openai.com/v1")
LLM_MODEL = os.environ.get("LLM_MODEL", "gpt-4o-mini")
LLM_TIMEOUT = float(os.environ.get("LLM_TIMEOUT", "25"))


def llm_chat(messages, temperature=0.2, max_tokens=600):
    """Call an OpenAI-compatible chat/completions endpoint.

    Returns the assistant text, or None if the LLM is unavailable/misconfigured.
    Callers must treat None as "use the rule-based answer" (evidence-first).
    """
    if not LLM_API_KEY:
        return None
    url = LLM_BASE_URL.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {LLM_API_KEY}",
        "Content-Type": "application/json",
    }
    body = {
        "model": LLM_MODEL,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    try:
        with httpx.Client(timeout=LLM_TIMEOUT) as client:
            resp = client.post(url, headers=headers, json=body)
        if resp.status_code >= 400:
            return None
        data = resp.json()
        return (data.get("choices") or [{}])[0].get("message", {}).get("content")
    except Exception:
        return None
