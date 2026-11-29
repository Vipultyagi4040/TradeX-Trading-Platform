import process from 'node:process';

/**
 * Production and staging deployment smoke test.
 * Runs non-destructive health, readiness, security header, and CORS checks
 * against a target TradeX deployment (defaults to http://127.0.0.1:5000).
 *
 * Usage:
 *   node server/src/scripts/productionSmokeTest.js [BASE_URL]
 */
const targetUrl = (process.argv[2] || process.env.TARGET_URL || 'http://127.0.0.1:5000').replace(
  /\/+$/,
  '',
);

async function testEndpoint(name, url, options, validator) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, options);
    const duration = Date.now() - t0;
    await validator(res);
    console.log(`[PASS] ${name} (${duration}ms) - Status: ${res.status}`);
    return true;
  } catch (err) {
    const duration = Date.now() - t0;
    console.error(`[FAIL] ${name} (${duration}ms): ${err.message}`);
    return false;
  }
}

export async function runProductionSmokeTest(baseUrl = targetUrl) {
  console.log(`\nStarting TradeX Production Smoke Test against ${baseUrl}...\n`);
  let passed = true;

  // 1. Health endpoint
  passed =
    (await testEndpoint('Health Endpoint', `${baseUrl}/api/v1/health`, {}, async (res) => {
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = await res.json();
      if (!body.success || body.data?.status !== 'ok') {
        throw new Error(`Unexpected body: ${JSON.stringify(body)}`);
      }
    })) && passed;

  // 2. Readiness endpoint
  passed =
    (await testEndpoint('Readiness Endpoint', `${baseUrl}/api/v1/ready`, {}, async (res) => {
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const body = await res.json();
      if (!body.success || body.data?.status !== 'ready') {
        throw new Error(`Unexpected body: ${JSON.stringify(body)}`);
      }
    })) && passed;

  // 3. Security Headers verification
  passed =
    (await testEndpoint('Security Headers Scan', `${baseUrl}/api/v1/health`, {}, async (res) => {
      const nosniff = res.headers.get('x-content-type-options');
      const frameOptions = res.headers.get('x-frame-options');
      const poweredBy = res.headers.get('x-powered-by');

      if (nosniff !== 'nosniff') throw new Error(`Expected nosniff, got ${nosniff}`);
      if (frameOptions !== 'DENY') throw new Error(`Expected DENY, got ${frameOptions}`);
      if (poweredBy) throw new Error(`X-Powered-By header should be removed, got ${poweredBy}`);
    })) && passed;

  // 4. CORS restriction on unauthorized origin
  passed =
    (await testEndpoint(
      'CORS Allow-List Restriction',
      `${baseUrl}/api/v1/health`,
      { headers: { Origin: 'https://unauthorized-attacker.example.com' } },
      async (res) => {
        const corsOrigin = res.headers.get('access-control-allow-origin');
        if (corsOrigin) {
          throw new Error(`Unauthorized origin was granted access: ${corsOrigin}`);
        }
      },
    )) && passed;

  // 5. Oversized Payload rejection (413)
  passed =
    (await testEndpoint(
      '10 KB Body Limit (413 Payload Too Large)',
      `${baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com', filler: 'x'.repeat(12000) }),
      },
      async (res) => {
        if (res.status !== 413) throw new Error(`Expected 413, got ${res.status}`);
      },
    )) && passed;

  // 6. Unauthenticated protected route rejection (401)
  passed =
    (await testEndpoint(
      'Auth Gate on Protected Route',
      `${baseUrl}/api/v1/orders`,
      {},
      async (res) => {
        if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
      },
    )) && passed;

  console.log(
    `\nProduction Smoke Test Result: ${passed ? 'ALL CHECKS PASSED' : 'FAILURES OCCURRED'}\n`,
  );
  return passed;
}

if (process.argv[1]?.endsWith('productionSmokeTest.js')) {
  runProductionSmokeTest()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error('Smoke test crashed:', err);
      process.exit(1);
    });
}
