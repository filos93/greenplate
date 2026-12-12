export default async function handler(req, res) {
  // Prevent Vercel Edge Network or browsers from caching health checks
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({
      status: 'error',
      message: 'Method not allowed',
    });
  }

  const requiredSecrets = [
    'SPOONACULAR_API_KEY',
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
  ];

  const missingSecrets = requiredSecrets.filter((key) => !process.env[key]);

  if (missingSecrets.length > 0) {
    return res.status(500).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      checks: {
        secrets: 'missing',
        redis: 'skipped',
      },
      missingCount: missingSecrets.length,
    });
  }

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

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
    return res.status(503).json({
      status: 'degraded',
      timestamp: new Date().toISOString(),
      checks: {
        secrets: 'configured',
        redis: 'unreachable',
      },
      error: error instanceof Error ? error.message : 'Unknown Redis error',
    });
  }
}
