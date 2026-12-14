import type { UserAccount } from '../types';

const USERS_KEY = 'mlt_users_v2';
const ACTIVE_USER_KEY = 'mlt_active_user_v2';

export const AVATAR_COLORS = [
  '#0D7A6F',
  '#C83E37',
  '#2563EB',
  '#7C3AED',
  '#D97706',
  '#059669',
  '#DB2777',
];

const DEFAULT_USER: UserAccount = {
  id: 'primary',
  name: 'Học viên chính',
  role: 'Kế toán / Văn phòng',
  color: '#0D7A6F',
  pin: '',
  team_code: '',
  created_at: new Date().toISOString(),
};

export function loadUsers(): UserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) {
      localStorage.setItem(USERS_KEY, JSON.stringify([DEFAULT_USER]));
      return [DEFAULT_USER];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore storage errors
  }
  return [DEFAULT_USER];
}

export function saveUsers(users: UserAccount[]): void {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getActiveUserId(): string {
  const users = loadUsers();
  const saved = localStorage.getItem(ACTIVE_USER_KEY);
  if (saved && users.some((u) => u.id === saved)) return saved;
  localStorage.setItem(ACTIVE_USER_KEY, users[0].id);
  return users[0].id;
}

export function getActiveUser(): UserAccount {
  const users = loadUsers();
  const id = getActiveUserId();
  return users.find((u) => u.id === id) ?? users[0];
}

export function setActiveUserId(userId: string): void {
  localStorage.setItem(ACTIVE_USER_KEY, userId);
}

export function createUserAccount(input: {
  name: string;
  role?: string;
  color?: string;
  pin?: string;
  team_code?: string;
}): UserAccount {
  const users = loadUsers();
  const slug = input.name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);
  const id = `${slug || 'user'}-${Date.now().toString(36).slice(-4)}`;
  const account: UserAccount = {
    id,
    name: input.name.trim(),
    role: input.role?.trim() || 'Thành viên nhóm',
    color: input.color || AVATAR_COLORS[users.length % AVATAR_COLORS.length],
    pin: input.pin?.trim() || '',
    team_code: input.team_code?.trim().toUpperCase() || '',
    created_at: new Date().toISOString(),
  };
  users.push(account);
  saveUsers(users);
  return account;
}

export function updateUserAccount(userId: string, patch: Partial<UserAccount>): UserAccount | null {
  const users = loadUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  users[idx] = {
    ...users[idx],
    ...patch,
    team_code: patch.team_code !== undefined ? patch.team_code.trim().toUpperCase() : users[idx].team_code,
  };
  saveUsers(users);
  return users[idx];
}

export function deleteUserAccount(userId: string): boolean {
  const users = loadUsers();
  if (users.length <= 1 || userId === 'primary') return false;
  const next = users.filter((u) => u.id !== userId);
  saveUsers(next);
  if (getActiveUserId() === userId) {
    setActiveUserId(next[0].id);
  }
  return true;
}

export function getDbNameForUser(userId: string): string {
  return userId === 'primary' ? 'MyLanguageTutorDB' : `MyLanguageTutorDB_${userId}`;
}
