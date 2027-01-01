import json
from collections.abc import AsyncIterator
import httpx
from app.config import settings


class CompanionProviderError(Exception):
    pass


async def stream_chat(messages: list[dict[str, str]]) -> AsyncIterator[str]:
    if not settings.companion_api_key:
        raise CompanionProviderError("The companion model provider is not configured.")
    url = f"{settings.companion_base_url.rstrip('/')}/chat/completions"
    headers = {"Authorization": f"Bearer {settings.companion_api_key}", "Content-Type": "application/json"}
    payload = {
        "model": settings.companion_model,
        "messages": messages,
        "stream": True,
        "max_tokens": settings.companion_max_output_tokens,
        "temperature": 0.2,
    }
    timeout = httpx.Timeout(settings.companion_timeout_seconds, connect=10.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                if response.status_code >= 400:
                    raise CompanionProviderError(f"Model provider returned HTTP {response.status_code}.")
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if not data or data == "[DONE]":
                        continue
                    try:
                        event = json.loads(data)
                        delta = event.get("choices", [{}])[0].get("delta", {}).get("content")
                        if isinstance(delta, str) and delta:
                            yield delta
                    except (ValueError, TypeError, IndexError, AttributeError):
                        continue
    except httpx.TimeoutException as exc:
        raise CompanionProviderError("The model provider timed out. Please retry.") from exc
    except httpx.HTTPError as exc:
        raise CompanionProviderError("The model provider is temporarily unavailable.") from exc
