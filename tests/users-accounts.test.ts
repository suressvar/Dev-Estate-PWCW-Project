import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scryptSync } from 'node:crypto';
import { NextRequest } from 'next/server';
import { createSession, SESSION_COOKIE } from '../src/lib/auth';
import { getDatabase } from '../src/lib/db-storage';
import { GET as getMe } from '../src/app/api/auth/me/route';
import { DELETE as deleteUser, GET as getUsers, PATCH as patchUser, POST as postUser } from '../src/app/api/users/route';

const adminPassword = 'Test-only-long-password!';

beforeEach(() => {
  vi.stubEnv('ESTATE_ADMIN_USERNAME', 'Admin');
  vi.stubEnv('ESTATE_ADMIN_PASSWORD_HASH', `test-salt:${scryptSync(adminPassword, 'test-salt', 64).toString('hex')}`);
  vi.stubEnv('ESTATE_SESSION_SECRET', 'test-only-secret-with-at-least-thirty-two-characters');
});

afterEach(() => vi.unstubAllEnvs());

function authHeaders(username: string, role: 'ADMIN' | 'MANAGER' | 'FIELD_STAFF' = 'ADMIN') {
  const account = getDatabase().userAccounts?.find(user => user.username === username);
  return {
    Cookie: `${SESSION_COOKIE}=${createSession(username, Date.now(), role, account && { accountId: account.id, sessionVersion: account.sessionVersion ?? 0 })}`,
    'Content-Type': 'application/json',
  };
}

describe('user account management and admin-only enforcement', () => {
  it('blocks unauthenticated requests to /api/users and /api/auth/me', async () => {
    expect((await getUsers(new NextRequest('http://localhost/api/users'))).status).toBe(401);
    expect((await postUser(new NextRequest('http://localhost/api/users', { method: 'POST', body: '{}' }))).status).toBe(401);
    expect((await getMe(new NextRequest('http://localhost/api/auth/me'))).status).toBe(401);
  });

  it('allows Admin to create accounts with hashed passwords and lets them sign in', async () => {
    const createRes = await postUser(
      new NextRequest('http://localhost/api/users', {
        method: 'POST',
        headers: authHeaders('Admin', 'ADMIN'),
        body: JSON.stringify({
          username: 'manager_one',
          fullName: 'Estate Manager',
          password: 'ManagerSecret!99',
          role: 'MANAGER',
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdPayload = await createRes.json();
    expect(createdPayload.account).toMatchObject({
      username: 'manager_one',
      fullName: 'Estate Manager',
      role: 'MANAGER',
      active: true,
    });
    expect(createdPayload.account.passwordHash).toBeUndefined();

    // Password in DB must be scrypt-hashed, never plaintext.
    const stored = getDatabase().userAccounts!;
    expect(stored).toHaveLength(1);
    expect(stored[0].passwordHash).not.toContain('ManagerSecret!99');
    expect(stored[0].passwordHash).toMatch(/^[a-f0-9]{32}:[a-f0-9]{128}$/);

    // Created account can sign in via /api/auth/login.
    vi.resetModules();
    const { POST: login } = await import('../src/app/api/auth/login/route');
    const loginRes = await login(
      new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'manager_one', password: 'ManagerSecret!99' }),
      })
    );
    expect(loginRes.status).toBe(200);
    const loginBody = await loginRes.json();
    expect(loginBody).toMatchObject({ success: true, username: 'manager_one', role: 'MANAGER' });

    // Rejects wrong password for created account.
    const badLogin = await login(
      new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'manager_one', password: 'WrongPassword!' }),
      })
    );
    expect(badLogin.status).toBe(401);
  });

  it('rejects duplicate usernames (case-insensitive) and weak passwords', async () => {
    const dupAdmin = await postUser(
      new NextRequest('http://localhost/api/users', {
        method: 'POST',
        headers: authHeaders('Admin', 'ADMIN'),
        body: JSON.stringify({ username: 'admin', password: 'Password123', role: 'MANAGER' }),
      })
    );
    expect(dupAdmin.status).toBe(409);

    const shortPw = await postUser(
      new NextRequest('http://localhost/api/users', {
        method: 'POST',
        headers: authHeaders('Admin', 'ADMIN'),
        body: JSON.stringify({ username: 'staff_1', password: '123', role: 'FIELD_STAFF' }),
      })
    );
    expect(shortPw.status).toBe(400);
    expect(getDatabase().userAccounts).toHaveLength(0);
  });

  it('prevents non-admin accounts (MANAGER / FIELD_STAFF) from adding, updating, or deleting accounts', async () => {
    // Seed an active manager and an active field staff account via Admin.
    for (const [uname, role] of [
      ['mgr_user', 'MANAGER'],
      ['staff_user', 'FIELD_STAFF'],
    ] as const) {
      const res = await postUser(
        new NextRequest('http://localhost/api/users', {
          method: 'POST',
          headers: authHeaders('Admin', 'ADMIN'),
          body: JSON.stringify({ username: uname, password: 'ValidPassword123', role }),
        })
      );
      expect(res.status).toBe(201);
    }

    const beforeCount = getDatabase().userAccounts!.length;
    const targetId = getDatabase().userAccounts![1].id;

    for (const [uname, role] of [
      ['mgr_user', 'MANAGER'],
      ['staff_user', 'FIELD_STAFF'],
    ] as const) {
      const viewRes = await getUsers(new NextRequest('http://localhost/api/users', { headers: authHeaders(uname, role) }));
      expect(viewRes.status).toBe(200);
      const viewBody = await viewRes.json();
      expect(viewBody.canManageAccounts).toBe(false);
      expect(viewBody.accounts).toEqual([]);

      const addRes = await postUser(
        new NextRequest('http://localhost/api/users', {
          method: 'POST',
          headers: authHeaders(uname, role),
          body: JSON.stringify({ username: 'rogue_user', password: 'ValidPassword123', role: 'ADMIN' }),
        })
      );
      expect(addRes.status).toBe(403);

      const patchRes = await patchUser(
        new NextRequest('http://localhost/api/users', {
          method: 'PATCH',
          headers: authHeaders(uname, role),
          body: JSON.stringify({ id: targetId, active: false }),
        })
      );
      expect(patchRes.status).toBe(403);

      const delRes = await deleteUser(
        new NextRequest(`http://localhost/api/users?id=${targetId}`, {
          method: 'DELETE',
          headers: authHeaders(uname, role),
        })
      );
      expect(delRes.status).toBe(403);
    }

    expect(getDatabase().userAccounts).toHaveLength(beforeCount);
  });

  it('allows a created ADMIN account to add accounts, and immediately revokes disabled/deleted sessions', async () => {
    const createSecondAdmin = await postUser(
      new NextRequest('http://localhost/api/users', {
        method: 'POST',
        headers: authHeaders('Admin', 'ADMIN'),
        body: JSON.stringify({ username: 'co_admin', password: 'CoAdminPass!1', role: 'ADMIN' }),
      })
    );
    expect(createSecondAdmin.status).toBe(201);
    const coAdminId = (await createSecondAdmin.json()).account.id;

    // Co-admin can create a staff account.
    const createStaff = await postUser(
      new NextRequest('http://localhost/api/users', {
        method: 'POST',
        headers: authHeaders('co_admin', 'ADMIN'),
        body: JSON.stringify({ username: 'field_1', password: 'FieldPass!1', role: 'FIELD_STAFF' }),
      })
    );
    expect(createStaff.status).toBe(201);

    // Co-admin cannot delete their own account or system-admin.
    expect(
      (await deleteUser(new NextRequest(`http://localhost/api/users?id=${coAdminId}`, { method: 'DELETE', headers: authHeaders('co_admin', 'ADMIN') }))).status
    ).toBe(400);
    expect(
      (await deleteUser(new NextRequest('http://localhost/api/users?id=system-admin', { method: 'DELETE', headers: authHeaders('co_admin', 'ADMIN') }))).status
    ).toBe(400);

    // Primary Admin disables co-admin -> co-admin session immediately invalidated.
    const disableRes = await patchUser(
      new NextRequest('http://localhost/api/users', {
        method: 'PATCH',
        headers: authHeaders('Admin', 'ADMIN'),
        body: JSON.stringify({ id: coAdminId, active: false }),
      })
    );
    expect(disableRes.status).toBe(200);

    expect((await getMe(new NextRequest('http://localhost/api/auth/me', { headers: authHeaders('co_admin', 'ADMIN') }))).status).toBe(401);
    expect(
      (await postUser(new NextRequest('http://localhost/api/users', { method: 'POST', headers: authHeaders('co_admin', 'ADMIN'), body: JSON.stringify({ username: 'x1', password: 'Password123', role: 'FIELD_STAFF' }) }))).status
    ).toBe(401);

    // Primary Admin deletes co-admin cleanly.
    expect(
      (await deleteUser(new NextRequest(`http://localhost/api/users?id=${coAdminId}`, { method: 'DELETE', headers: authHeaders('Admin', 'ADMIN') }))).status
    ).toBe(200);
  });
});
