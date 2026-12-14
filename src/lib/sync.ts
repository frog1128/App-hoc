import type { TeamMemberSnapshot, UserAccount } from '../types';
import { buildTeamSnapshotForUser, exportBackup, getActiveDB, importBackup } from './db';
import { loadUsers, updateUserAccount } from './users';

export interface CloudSyncStatus {
  available: boolean;
  message: string;
}

export async function checkCloudSyncStatus(): Promise<CloudSyncStatus> {
  try {
    const res = await fetch('/api/sync/status');
    if (!res.ok) {
      return { available: false, message: 'Chế độ cục bộ (chưa kết nối Cloudflare KV).' };
    }
    const data = (await res.json()) as { kv_connected?: boolean; message?: string };
    return {
      available: Boolean(data.kv_connected),
      message:
        data.message ||
        (data.kv_connected
          ? 'Đã kết nối Cloudflare KV — Đồng bộ PC ↔ iPhone sẵn sàng.'
          : 'Worker đang chạy nhưng chưa gắn KV namespace TUTOR_SYNC.'),
    };
  } catch {
    return { available: false, message: 'Đang chạy chế độ Offline / cục bộ.' };
  }
}

export async function pushUserToCloud(
  account: UserAccount
): Promise<{ ok: boolean; message: string; snapshot?: TeamMemberSnapshot }> {
  const teamCode = account.team_code?.trim().toUpperCase();
  if (!teamCode) {
    return { ok: false, message: 'Hãy nhập Mã Nhóm (Team Code) trước khi đồng bộ lên Cloud.' };
  }

  try {
    const db = getActiveDB();
    const [backup, snapshot] = await Promise.all([
      exportBackup(db),
      buildTeamSnapshotForUser(account, 'cloud'),
    ]);

    const res = await fetch('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        team_code: teamCode,
        user_id: account.id,
        pin: account.pin || '',
        snapshot,
        backup,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        message: data.error || 'Chưa kết nối Cloudflare KV. Bạn vẫn có thể dùng Mã đồng bộ nhanh hoặc xuất JSON.',
      };
    }

    updateUserAccount(account.id, { last_synced_at: new Date().toISOString() });
    return { ok: true, message: `Đã đẩy tiến độ của ${account.name} lên nhóm ${teamCode}!`, snapshot };
  } catch {
    return {
      ok: false,
      message: 'Không thể kết nối máy chủ đồng bộ (đang offline hoặc chưa deploy Worker KV).',
    };
  }
}

export async function pullUserFromCloud(
  teamCode: string,
  userId: string,
  pin: string
): Promise<{ ok: boolean; message: string }> {
  const cleanTeam = teamCode.trim().toUpperCase();
  if (!cleanTeam || !userId.trim()) {
    return { ok: false, message: 'Cần nhập Mã Nhóm và User ID để tải dữ liệu từ Cloud.' };
  }

  try {
    const url = `/api/sync/pull?team=${encodeURIComponent(cleanTeam)}&user=${encodeURIComponent(
      userId.trim()
    )}&pin=${encodeURIComponent(pin.trim())}`;
    const res = await fetch(url);
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      backup?: unknown;
    };
    if (!res.ok || !data.ok || !data.backup) {
      return { ok: false, message: data.error || 'Không tìm thấy bản sao lưu trên Cloud hoặc sai mã PIN.' };
    }

    const imported = await importBackup(data.backup, getActiveDB());
    if (!imported.ok) {
      return { ok: false, message: imported.error || 'Lỗi nhập dữ liệu từ Cloud.' };
    }
    return { ok: true, message: 'Đã đồng bộ toàn bộ tiến độ từ Cloud về thiết bị này!' };
  } catch {
    return { ok: false, message: 'Không thể kết nối máy chủ đồng bộ Cloud.' };
  }
}

export async function fetchTeamMembers(teamCode?: string): Promise<{
  members: TeamMemberSnapshot[];
  cloudConnected: boolean;
}> {
  // Always compute local users first so comparison works 100% offline too
  const localAccounts = loadUsers();
  const localSnapshots = await Promise.all(
    localAccounts.map((acc) => buildTeamSnapshotForUser(acc, 'local'))
  );

  const cleanTeam = teamCode?.trim().toUpperCase();
  if (!cleanTeam) {
    return { members: localSnapshots, cloudConnected: false };
  }

  try {
    const res = await fetch(`/api/sync/team?team=${encodeURIComponent(cleanTeam)}`);
    if (!res.ok) return { members: localSnapshots, cloudConnected: false };
    const data = (await res.json()) as { ok?: boolean; members?: TeamMemberSnapshot[] };
    if (!data.ok || !Array.isArray(data.members)) {
      return { members: localSnapshots, cloudConnected: false };
    }

    // Merge cloud members with local members (cloud wins for same user_id if newer)
    const map = new Map<string, TeamMemberSnapshot>();
    for (const m of localSnapshots) map.set(m.user_id, m);
    for (const cm of data.members) {
      const existing = map.get(cm.user_id);
      if (!existing || cm.updated_at >= existing.updated_at) {
        map.set(cm.user_id, { ...cm, source: 'cloud' });
      }
    }
    return { members: Array.from(map.values()), cloudConnected: true };
  } catch {
    return { members: localSnapshots, cloudConnected: false };
  }
}

/**
 * Generates a compact base64 sync token for quick PC <-> iPhone transfer even without Cloudflare KV.
 */
export async function generateQuickSyncCode(): Promise<string> {
  const backup = await exportBackup(getActiveDB());
  const json = JSON.stringify(backup);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `MLT2:${btoa(binary)}`;
}

export async function applyQuickSyncCode(code: string): Promise<{ ok: boolean; message: string }> {
  const trimmed = code.trim();
  if (!trimmed.startsWith('MLT2:')) {
    return { ok: false, message: 'Mã đồng bộ không hợp lệ (phải bắt đầu bằng MLT2:).' };
  }
  try {
    const binary = atob(trimmed.slice(5));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    const res = await importBackup(parsed, getActiveDB());
    if (!res.ok) return { ok: false, message: res.error || 'Dữ liệu đồng bộ bị lỗi.' };
    return { ok: true, message: 'Đã nhập tiến độ từ thiết bị kia thành công!' };
  } catch {
    return { ok: false, message: 'Không thể giải mã chuỗi đồng bộ. Hãy copy đầy đủ toàn bộ mã.' };
  }
}
