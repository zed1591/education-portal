import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 200 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<200'],
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:8080';
const USERNAME = __ENV.LOAD_TEST_USER || 'admin';
const PASSWORD = __ENV.LOAD_TEST_PASSWORD || 'AdminPassword2026!';

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ username: USERNAME, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(loginRes, {
    'login succeeded': (r) => r.status === 200 && Boolean(r.json('accessToken')),
  });
  return { token: loginRes.json('accessToken') };
}

export default function (data) {
  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, { 'health 200': (r) => r.status === 200 });

  if (data.token) {
    const headers = { Authorization: `Bearer ${data.token}` };
    const meRes = http.get(`${BASE_URL}/api/v1/users/me`, { headers });
    check(meRes, { 'users/me 200': (r) => r.status === 200 });

    const unitsRes = http.get(`${BASE_URL}/api/v1/academic/units`, { headers });
    check(unitsRes, { 'academic/units 200': (r) => r.status === 200 });
  }

  sleep(0.5);
}
