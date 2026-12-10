// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import UsersPage from '../src/app/users/page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Users & Roles page account controls', () => {
  it('shows Add Account button and creates an account when signed in as Admin', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/users' && (!init?.method || init.method === 'GET')) {
        return Response.json({
          currentUser: { username: 'Admin', role: 'ADMIN', isSystemAdmin: true },
          canManageAccounts: true,
          accounts: [
            {
              id: 'system-admin',
              username: 'Admin',
              fullName: 'System Administrator',
              role: 'ADMIN',
              active: true,
              isSystemAdmin: true,
              createdAt: '',
            },
          ],
        });
      }
      if (url === '/api/users' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        return Response.json(
          {
            account: {
              id: 'usr-1',
              username: body.username,
              fullName: body.fullName || body.username,
              role: body.role,
              active: true,
              isSystemAdmin: false,
              createdAt: '2026-11-28',
            },
          },
          { status: 201 }
        );
      }
      return Response.json({ error: 'Not found' }, { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);
    render(<UsersPage />);

    const addBtn = await screen.findByRole('button', { name: 'Add Account' });
    fireEvent.click(addBtn);

    fireEvent.change(screen.getByLabelText('Username *'), { target: { value: 'field_lead' } });
    fireEvent.change(screen.getByLabelText('Display Name (Optional)'), { target: { value: 'Raju' } });
    fireEvent.change(screen.getByLabelText('Password *'), { target: { value: 'Secret#123' } });
    fireEvent.change(screen.getByLabelText('Role *'), { target: { value: 'MANAGER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/users', expect.objectContaining({ method: 'POST' })));
    await screen.findByText(/Account "field_lead" created successfully\./);
  });

  it('hides Add Account button and restricts management for non-admin accounts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          currentUser: { username: 'manager_user', role: 'MANAGER', isSystemAdmin: false },
          canManageAccounts: false,
          accounts: [],
        })
      )
    );

    render(<UsersPage />);

    await screen.findByText(/Only an administrator account can view, add, or manage user accounts\./);
    expect(screen.queryByRole('button', { name: 'Add Account' })).toBeNull();
  });
});
