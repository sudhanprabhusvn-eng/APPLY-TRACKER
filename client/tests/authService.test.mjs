import assert from 'node:assert/strict';
import test from 'node:test';
import apiClient, {
  API_BASE_URL,
  checkApiHealth,
  subscribeToUnauthorized,
} from '../src/services/api.js';
import authService from '../src/services/authService.js';
import { ApiError } from '../src/utils/apiError.js';

function createAxiosResponse(config, status, data) {
  return {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
    request: {},
  };
}

function createAxiosError(config, { status, data, code, message, request = {} }) {
  const err = new Error(message || 'Request failed');
  err.config = config;
  err.code = code;
  err.request = request;
  if (status !== undefined) {
    err.response = createAxiosResponse(config, status, data);
  }
  return err;
}

function withIsolatedStorageAndAdapter(adapterFn, fn) {
  const originalAdapter = apiClient.defaults.adapter;
  const storageTrap = new Proxy(
    {},
    {
      get() {
        throw new Error('Forbidden storage access: JWT/session must not touch Web Storage');
      },
      set() {
        throw new Error('Forbidden storage write: JWT/session must not touch Web Storage');
      },
    }
  );

  const origLocalStorage = globalThis.localStorage;
  const origSessionStorage = globalThis.sessionStorage;

  Object.defineProperty(globalThis, 'localStorage', {
    value: storageTrap,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: storageTrap,
    configurable: true,
    writable: true,
  });

  apiClient.defaults.adapter = adapterFn;

  return Promise.resolve()
    .then(fn)
    .finally(() => {
      apiClient.defaults.adapter = originalAdapter;
      if (origLocalStorage === undefined) {
        delete globalThis.localStorage;
      } else {
        Object.defineProperty(globalThis, 'localStorage', {
          value: origLocalStorage,
          configurable: true,
          writable: true,
        });
      }
      if (origSessionStorage === undefined) {
        delete globalThis.sessionStorage;
      } else {
        Object.defineProperty(globalThis, 'sessionStorage', {
          value: origSessionStorage,
          configurable: true,
          writable: true,
        });
      }
    });
}

test('apiClient enables withCredentials, uses API_BASE_URL, and preserves /health', async () => {
  assert.equal(apiClient.defaults.withCredentials, true);
  assert.equal(API_BASE_URL, 'http://localhost:5000/api');

  let capturedConfig = null;
  await withIsolatedStorageAndAdapter(
    async (config) => {
      capturedConfig = config;
      return createAxiosResponse(config, 200, {
        success: true,
        message: 'ApplyTrack API is running',
      });
    },
    async () => {
      const health = await checkApiHealth();
      assert.deepEqual(health, {
        success: true,
        message: 'ApplyTrack API is running',
      });
    }
  );

  assert.equal(capturedConfig.withCredentials, true);
  assert.equal(capturedConfig.url, '/health');
});

test('authService.getCurrentUser returns user on 200 and throws normalized 401 ApiError when unauthenticated', async () => {
  const sampleUser = {
    id: 'user-1',
    name: 'Sudhan',
    email: 'sudhan@example.com',
    themePreference: 'system',
  };

  await withIsolatedStorageAndAdapter(
    async (config) => {
      assert.equal(config.url, '/auth/me');
      assert.equal(config.withCredentials, true);
      return createAxiosResponse(config, 200, {
        success: true,
        data: { user: sampleUser },
      });
    },
    async () => {
      const user = await authService.getCurrentUser();
      assert.deepEqual(user, sampleUser);
    }
  );

  await withIsolatedStorageAndAdapter(
    async (config) => {
      throw createAxiosError(config, {
        status: 401,
        data: { success: false, message: 'Authentication required' },
      });
    },
    async () => {
      await assert.rejects(
        () => authService.getCurrentUser(),
        (err) => err instanceof ApiError && err.status === 401 && err.message === 'Authentication required'
      );
    }
  );
});

test('authService.login and authService.register follow exact backend response contracts without Web Storage', async () => {
  const loginUser = { id: 'u-1', name: 'Sudhan', email: 'sudhan@example.com' };
  const registerUser = { id: 'u-2', name: 'New User', email: 'new@example.com' };

  await withIsolatedStorageAndAdapter(
    async (config) => {
      if (config.url === '/auth/login') {
        assert.equal(config.method, 'post');
        assert.equal(config.withCredentials, true);
        return createAxiosResponse(config, 200, {
          success: true,
          message: 'Login successful',
          data: { user: loginUser },
        });
      }
      if (config.url === '/auth/register') {
        assert.equal(config.method, 'post');
        return createAxiosResponse(config, 201, {
          success: true,
          message: 'User registered successfully',
          data: { user: registerUser },
        });
      }
      if (config.url === '/auth/logout') {
        assert.equal(config.method, 'post');
        return createAxiosResponse(config, 200, {
          success: true,
          message: 'Logged out successfully',
        });
      }
      throw new Error(`Unexpected URL ${config.url}`);
    },
    async () => {
      const loginRes = await authService.login({ email: 'sudhan@example.com', password: 'Password123!' });
      assert.deepEqual(loginRes, { user: loginUser, message: 'Login successful' });

      const regRes = await authService.register({
        name: 'New User',
        email: 'new@example.com',
        password: 'Password123!',
      });
      assert.deepEqual(regRes, {
        user: registerUser,
        message: 'User registered successfully',
        authenticated: false,
      });

      const logoutRes = await authService.logout();
      assert.deepEqual(logoutRes, { message: 'Logged out successfully' });
    }
  );
});

test('subscribeToUnauthorized notifies on protected 401 responses but ignores login/register/password 401s', async () => {
  const events = [];
  const unsubscribe = subscribeToUnauthorized((err) => events.push(err));

  try {
    await withIsolatedStorageAndAdapter(
      async (config) => {
        throw createAxiosError(config, {
          status: 401,
          data: { success: false, message: 'Unauthorized' },
        });
      },
      async () => {
        await assert.rejects(() => apiClient.post('/auth/login', {}), ApiError);
        await assert.rejects(() => apiClient.post('/auth/register', {}), ApiError);
        await assert.rejects(() => apiClient.patch('/auth/password', {}), ApiError);
        assert.equal(events.length, 0);

        await assert.rejects(() => apiClient.get('/applications'), ApiError);
        assert.equal(events.length, 1);
        assert.equal(events[0].status, 401);
      }
    );
  } finally {
    unsubscribe();
  }
});

test('network errors normalize to ApiError with isNetworkError=true', async () => {
  await withIsolatedStorageAndAdapter(
    async (config) => {
      throw createAxiosError(config, {
        code: 'ERR_NETWORK',
        message: 'Network Error',
      });
    },
    async () => {
      await assert.rejects(
        () => authService.getCurrentUser(),
        (err) => err instanceof ApiError && err.isNetworkError === true && err.status === null
      );
    }
  );
});
