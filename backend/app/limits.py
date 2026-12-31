import time
from collections import defaultdict, deque


class Limiter:
    """A small in-memory rate limiter. Counts reset when the server restarts."""

    def __init__(self, limit: int, seconds: int = 3600):
        self.limit, self.seconds = limit, seconds
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, now: float | None = None) -> bool:
        now = time.time() if now is None else now
        q = self.hits[key]
        while q and q[0] <= now - self.seconds:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        if len(self.hits) > 5000:
            for k in [k for k, v in self.hits.items() if not v or v[-1] <= now - self.seconds]:
                del self.hits[k]
        return True
