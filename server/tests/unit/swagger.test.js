import express from 'express';
import request from 'supertest';
import { mountSwaggerDocs } from '../../src/config/swagger.js';

describe('Swagger / OpenAPI Docs Config & Guard unit test', () => {
  test('returns early when SWAGGER_ENABLED is false', async () => {
    const app = express();
    mountSwaggerDocs(app, { SWAGGER_ENABLED: false });

    const res = await request(app).get('/api/docs.json');
    expect(res.status).toBe(404);
  });

  test('mounts docs and serves openapi spec when enabled in non-production', async () => {
    const app = express();
    mountSwaggerDocs(app, {
      SWAGGER_ENABLED: true,
      NODE_ENV: 'development',
    });

    const res = await request(app).get('/api/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.info.title).toBe('TradeX Paper-Trading API');
    expect(res.body.paths).toBeDefined();
    expect(res.body.paths['/api/v1/auth/register']).toBeDefined();
    expect(res.body.paths['/api/v1/orders']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/users']).toBeDefined();
  });

  test('enforces HTTP Basic Auth in production when credentials are configured', async () => {
    const app = express();
    mountSwaggerDocs(app, {
      SWAGGER_ENABLED: true,
      NODE_ENV: 'production',
      SWAGGER_AUTH_USER: 'admin',
      SWAGGER_AUTH_PASS: 'topsecret',
    });

    // Unauthenticated -> 401
    const noAuth = await request(app).get('/api/docs.json');
    expect(noAuth.status).toBe(401);
    expect(noAuth.headers['www-authenticate']).toContain('Basic realm=');

    // Wrong password -> 401
    const badAuth = await request(app)
      .get('/api/docs.json')
      .set('Authorization', 'Basic ' + Buffer.from('admin:wrongpass').toString('base64'));
    expect(badAuth.status).toBe(401);

    // Wrong username length -> 401
    const badUser = await request(app)
      .get('/api/docs.json')
      .set('Authorization', 'Basic ' + Buffer.from('someoneelse:topsecret').toString('base64'));
    expect(badUser.status).toBe(401);

    // Valid credentials -> 200
    const okAuth = await request(app)
      .get('/api/docs.json')
      .set('Authorization', 'Basic ' + Buffer.from('admin:topsecret').toString('base64'));
    expect(okAuth.status).toBe(200);
    expect(okAuth.body.openapi).toBe('3.1.0');
  });
});
