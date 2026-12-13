export default async function handler(req, res) {
  // Prevent Vercel Edge Network or browsers from caching health checks
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  // Support both GET and HEAD (UptimeRobot's default HTTP check method)
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({
      status: 'error',
      message: 'Method not allowed',
    });
  }

  // Resolve secrets with fallback to Vercel Marketplace Upstash integration names (KV_REST_API_*)
  const spoonacularKey = process.env.SPOONACULAR_API_KEY?.trim() || '';
  const rawRedisUrl = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const redisToken = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  const missingCount = [spoonacularKey, rawRedisUrl, redisToken].filter((val) => !val).length;

  if (missingCount > 0) {
    return res.status(500).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      checks: {
        secrets: 'missing',
        redis: 'skipped',
      },
      missingCount,
    });
  }

  // Normalize trailing slashes in Redis URL
  const redisUrl = rawRedisUrl.replace(/\/+$/, '');

  try {
    const start = Date.now();
    const response = await fetch(`${redisUrl}/ping`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${redisToken}`,
      },
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      throw new Error(`Upstash Redis responded with HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (payload?.result !== 'PONG') {
      throw new Error('Unexpected Redis PING response payload');
    }

    const latencyMs = Date.now() - start;

    return res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      checks: {
        secrets: 'configured',
        redis: 'connected',
        redisLatencyMs: latencyMs,
      },
    });
  } catch (error) {
    console.error('[api/health] Redis connectivity check failed:', error);

    const reason =
      error instanceof Error && error.name === 'TimeoutError'
        ? 'Redis ping timed out after 3000ms'
        : error instanceof Error
          ? error.message
          : 'Unknown Redis error';

    return res.status(503).json({
      status: 'degraded',
      timestamp: new Date().toISOString(),
      checks: {
        secrets: 'configured',
        redis: 'unreachable',
      },
      error: reason,
    });
  }
}
