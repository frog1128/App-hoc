import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Flame,
  KeyRound,
  RefreshCw,
  Smartphone,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { TeamMemberSnapshot, UserAccount } from '../types';
import {
  applyQuickSyncCode,
  checkCloudSyncStatus,
  fetchTeamMembers,
  generateQuickSyncCode,
  pullUserFromCloud,
  pushUserToCloud,
} from '../lib/sync';
import {
  AVATAR_COLORS,
  createUserAccount,
  deleteUserAccount,
  loadUsers,
  updateUserAccount,
} from '../lib/users';

interface TeamPageProps {
  activeUser: UserAccount;
  onSwitchUser: (userId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function TeamPage({
  activeUser,
  onSwitchUser,
  onRefresh,
  onToast,
}: TeamPageProps) {
  const [users, setUsers] = useState<UserAccount[]>(() => loadUsers());
  const [members, setMembers] = useState<TeamMemberSnapshot[]>([]);
  const [sortBy, setSortBy] = useState<'today' | 'week' | 'total' | 'streak'>('today');
  const [cloudStatus, setCloudStatus] = useState<{ available: boolean; message: string }>({
    available: false,
    message: 'Đang kiểm tra kết nối Cloudflare KV...',
  });
  const [syncing, setSyncing] = useState(false);

  // Edit active user profile / Team Code / PIN
  const [editName, setEditName] = useState(activeUser.name);
  const [editRole, setEditRole] = useState(activeUser.role);
  const [editTeamCode, setEditTeamCode] = useState(activeUser.team_code || '');
  const [editPin, setEditPin] = useState(activeUser.pin || '');

  // Create new member form
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newColor, setNewColor] = useState(AVATAR_COLORS[1]);

  // Quick Sync Code (PC <-> iPhone without KV)
  const [quickCodeInput, setQuickCodeInput] = useState('');

  useEffect(() => {
    setEditName(activeUser.name);
    setEditRole(activeUser.role);
    setEditTeamCode(activeUser.team_code || '');
    setEditPin(activeUser.pin || '');
  }, [activeUser]);

  const reloadTeam = async (teamCodeOverride?: string) => {
    setUsers(loadUsers());
    const [status, teamData] = await Promise.all([
      checkCloudSyncStatus(),
      fetchTeamMembers(teamCodeOverride ?? activeUser.team_code),
    ]);
    setCloudStatus(status);
    setMembers(teamData.members);
  };

  useEffect(() => {
    reloadTeam();
  }, [activeUser.id, activeUser.team_code]);

  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      if (sortBy === 'today') return b.today_minutes - a.today_minutes || b.total_minutes - a.total_minutes;
      if (sortBy === 'week') return b.week_minutes - a.week_minutes;
      if (sortBy === 'streak') return b.streak_days - a.streak_days;
      return b.total_minutes - a.total_minutes;
    });
  }, [members, sortBy]);

  const maxMetric = useMemo(() => {
    const vals = sortedMembers.map((m) =>
      sortBy === 'today'
        ? m.today_minutes
        : sortBy === 'week'
        ? m.week_minutes
        : sortBy === 'streak'
        ? m.streak_days
        : m.total_minutes
    );
    return Math.max(1, ...vals);
  }, [sortedMembers, sortBy]);

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      onToast('Tên người học không được để trống.');
      return;
    }
    updateUserAccount(activeUser.id, {
      name: editName.trim(),
      role: editRole.trim() || 'Thành viên nhóm',
      team_code: editTeamCode.trim().toUpperCase(),
      pin: editPin.trim(),
    });
    await onSwitchUser(activeUser.id);
    await reloadTeam(editTeamCode.trim().toUpperCase());
    onToast('Đã lưu hồ sơ người học & Mã Nhóm!');
  };

  const handleCreateUser = async () => {
    if (!newName.trim()) {
      onToast('Nhập tên thành viên mới trước khi tạo.');
      return;
    }
    const created = createUserAccount({
      name: newName,
      role: newRole || 'Thành viên nhóm',
      color: newColor,
      pin: newPin,
      team_code: editTeamCode.trim().toUpperCase(),
    });
    setNewName('');
    setNewRole('');
    setNewPin('');
    await onSwitchUser(created.id);
    await reloadTeam(created.team_code);
    onToast(`Đã tạo và chuyển sang hồ sơ “${created.name}”!`);
  };

  const handleDeleteUser = async (userId: string) => {
    if (!deleteUserAccount(userId)) {
      onToast('Không thể xóa hồ sơ chính mặc định.');
      return;
    }
    const remaining = loadUsers();
    await onSwitchUser(remaining[0].id);
    await reloadTeam();
    onToast('Đã xóa hồ sơ thành viên khỏi thiết bị.');
  };

  const handleCloudPush = async () => {
    setSyncing(true);
    const updated = updateUserAccount(activeUser.id, {
      name: editName.trim() || activeUser.name,
      role: editRole.trim() || activeUser.role,
      team_code: editTeamCode.trim().toUpperCase(),
      pin: editPin.trim(),
    });
    const res = await pushUserToCloud(updated ?? activeUser);
    setSyncing(false);
    onToast(res.message);
    if (res.ok) await reloadTeam(editTeamCode.trim().toUpperCase());
  };

  const handleCloudPull = async () => {
    setSyncing(true);
    const res = await pullUserFromCloud(editTeamCode, activeUser.id, editPin);
    setSyncing(false);
    onToast(res.message);
    if (res.ok) {
      await onRefresh();
      await reloadTeam(editTeamCode.trim().toUpperCase());
    }
  };

  const handleCopyQuickSync = async () => {
    const code = await generateQuickSyncCode();
    try {
      await navigator.clipboard.writeText(code);
      onToast('Đã copy Mã đồng bộ nhanh! Gửi qua Zalo/AirDrop sang iPhone hoặc PC rồi dán vào ô bên dưới.');
    } catch {
      setQuickCodeInput(code);
      onToast('Đã tạo Mã đồng bộ vào ô bên dưới — hãy copy toàn bộ mã này.');
    }
  };

  const handleApplyQuickSync = async () => {
    if (!quickCodeInput.trim()) {
      onToast('Hãy dán Mã đồng bộ (MLT2:...) từ thiết bị kia vào ô trước.');
      return;
    }
    const res = await applyQuickSyncCode(quickCodeInput);
    onToast(res.message);
    if (res.ok) {
      setQuickCodeInput('');
      await onRefresh();
      await reloadTeam();
    }
  };

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Đội nhóm & Đồng bộ PC ↔ iPhone</h1>
          <p className="page-subtitle">
            Cài nhiều User cho team nhỏ, đối chiếu tiến độ học và đồng bộ dữ liệu giữa máy tính & iPhone
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={() => reloadTeam()}
        >
          <RefreshCw size={14} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Section 1: Team Leaderboard & Comparison */}
      <div className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="row">
            <Trophy size={18} color="var(--warning)" />
            <div>
              <h2 className="card-title">Bảng đối chiếu tiến độ Team ({sortedMembers.length} người)</h2>
              <p className="card-meta">
                {activeUser.team_code
                  ? `Mã nhóm hiện tại: ${activeUser.team_code}`
                  : 'Đang đối chiếu các User trên thiết bị (nhập Mã Nhóm bên dưới để gom thêm thành viên qua Cloud)'}
              </p>
            </div>
          </div>
          <div className="chip-row">
            {(
              [
                ['today', 'Hôm nay'],
                ['week', '7 ngày'],
                ['total', 'Tổng phút'],
                ['streak', 'Chuỗi ngày'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`chip ${sortBy === k ? 'active' : ''}`}
                style={{ minHeight: 32, padding: '2px 10px', fontSize: 12 }}
                onClick={() => setSortBy(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="stack-sm">
          {sortedMembers.map((m, idx) => {
            const val =
              sortBy === 'today'
                ? m.today_minutes
                : sortBy === 'week'
                ? m.week_minutes
                : sortBy === 'streak'
                ? m.streak_days
                : m.total_minutes;
            const barPct = Math.max(6, Math.round((val / maxMetric) * 100));
            const isMe = m.user_id === activeUser.id;
            return (
              <div key={m.user_id} className={`rank-row ${isMe ? 'is-me' : ''}`}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <strong style={{ width: 20, color: 'var(--text-muted)' }}>#{idx + 1}</strong>
                      <span
                        className="user-avatar-dot"
                        style={{ background: m.color, width: 26, height: 26, fontSize: 12 }}
                      >
                        {m.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
                          {m.name}{' '}
                          {isMe && <span className="badge badge-en">Bạn</span>}
                        </div>
                        <div className="card-meta">
                          {m.role} • Anh {m.en_level} / Trung {m.zh_level} • {m.vocab_mastered} từ thuộc
                        </div>
                      </div>
                    </div>
                    <div className="row-wrap">
                      <span className="badge badge-warning">
                        <Flame size={12} /> {m.streak_days}d
                      </span>
                      <span className="badge badge-success">
                        {sortBy === 'streak' ? `${val} ngày` : `${val} phút`}
                      </span>
                    </div>
                  </div>
                  <div className="progress-track" style={{ height: 6, marginTop: 8 }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${barPct}%`, background: m.color }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Cloud Sync PC <-> iPhone */}
      <div className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="row">
            <Cloud size={18} color="var(--brand-primary)" />
            <div>
              <h2 className="card-title">Đồng bộ PC ↔ iPhone (Cloudflare KV)</h2>
              <p className="card-meta">{cloudStatus.message}</p>
            </div>
          </div>
          <span className={`badge ${cloudStatus.available ? 'badge-success' : 'badge-warning'}`}>
            {cloudStatus.available ? 'Cloud KV Sẵn sàng' : 'Chưa gắn KV'}
          </span>
        </div>

        <div className="grid-2-responsive">
          <div className="field-group">
            <label className="field-label" htmlFor="u-name">
              Tên hiển thị của bạn
            </label>
            <input
              id="u-name"
              className="input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="u-role">
              Vai trò / Bộ phận
            </label>
            <input
              id="u-role"
              className="input"
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              placeholder="vd: Kế toán tổng hợp"
            />
          </div>
        </div>

        <div className="grid-2-responsive">
          <div className="field-group">
            <label className="field-label" htmlFor="u-team">
              Mã Nhóm (Team Code) — dùng chung cho cả team
            </label>
            <input
              id="u-team"
              className="input mono"
              value={editTeamCode}
              onChange={(e) => setEditTeamCode(e.target.value.toUpperCase())}
              placeholder="vd: TEAM-KT2026"
            />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="u-pin">
              Mã PIN cá nhân (4 số, bảo vệ ghi đè)
            </label>
            <input
              id="u-pin"
              className="input mono"
              value={editPin}
              onChange={(e) => setEditPin(e.target.value)}
              placeholder="vd: 1234 (tùy chọn)"
            />
          </div>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn btn-sm btn-secondary" onClick={handleSaveProfile}>
            <CheckCircle2 size={14} />
            <span>Lưu hồ sơ</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={syncing}
            onClick={handleCloudPush}
          >
            <CloudUpload size={14} />
            <span>Đẩy tiến độ lên Cloud</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-soft"
            disabled={syncing}
            onClick={handleCloudPull}
          >
            <CloudDownload size={14} />
            <span>Tải tiến độ về máy này</span>
          </button>
        </div>

        <div className="divider" />

        {/* Instant Sync Code fallback (works even without Cloudflare KV!) */}
        <div className="stack-sm">
          <div className="row">
            <Smartphone size={16} color="var(--active-accent)" />
            <strong style={{ fontSize: 13.5 }}>
              Đồng bộ nhanh PC ↔ iPhone không cần cấu hình (Mã Sync)
            </strong>
          </div>
          <p className="card-meta">
            Nếu bạn chưa gắn Cloudflare KV, chỉ cần bấm Copy Mã Sync ở máy tính, gửi sang iPhone (qua Zalo/AirDrop) rồi dán vào đây để đồng bộ ngay 100% tiến độ.
          </p>
          <div className="row-wrap">
            <button type="button" className="btn btn-sm btn-secondary" onClick={handleCopyQuickSync}>
              <Copy size={14} />
              <span>Tạo & Copy Mã Sync của máy này</span>
            </button>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <input
              className="input mono"
              value={quickCodeInput}
              onChange={(e) => setQuickCodeInput(e.target.value)}
              placeholder="Dán mã MLT2:... từ thiết bị kia vào đây"
            />
            <button
              type="button"
              className="btn btn-sm btn-accent"
              onClick={handleApplyQuickSync}
            >
              <KeyRound size={14} />
              <span>Nhập</span>
            </button>
          </div>
        </div>
      </div>

      {/* Section 3: Local User Switcher & Add Member */}
      <div className="card stack-md">
        <div className="row">
          <Users size={18} color="var(--active-accent)" />
          <div>
            <h2 className="card-title">Chuyển nhanh User & Thêm thành viên ({users.length})</h2>
            <p className="card-meta">Mỗi User có kho từ vựng, điểm yếu và lịch sử học tách biệt hoàn toàn</p>
          </div>
        </div>

        <div className="stack-sm">
          {users.map((u) => {
            const isCurrent = u.id === activeUser.id;
            return (
              <div key={u.id} className={`rank-row ${isCurrent ? 'is-me' : ''}`}>
                <div className="row" style={{ minWidth: 0 }}>
                  <span
                    className="user-avatar-dot"
                    style={{ background: u.color, width: 28, height: 28, fontSize: 12 }}
                  >
                    {u.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{u.name}</div>
                    <div className="card-meta">
                      {u.role} • ID: <code>{u.id}</code>
                    </div>
                  </div>
                </div>
                <div className="row-wrap">
                  {isCurrent ? (
                    <span className="badge badge-success">Đang dùng</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-soft"
                      onClick={() => onSwitchUser(u.id)}
                    >
                      Chuyển sang
                    </button>
                  )}
                  {u.id !== 'primary' && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-soft"
                      aria-label={`Xóa ${u.name}`}
                      onClick={() => handleDeleteUser(u.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="card-subtle stack-sm">
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>Thêm thành viên mới vào thiết bị / team</div>
          <div className="grid-2-responsive">
            <input
              className="input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Tên thành viên (vd: Minh Anh)"
            />
            <input
              className="input"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Vai trò (vd: Kế toán công nợ)"
            />
          </div>
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div className="row-wrap">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Chọn màu ${c}`}
                  onClick={() => setNewColor(c)}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: c,
                    border: newColor === c ? '3px solid #171A1D' : '2px solid #fff',
                  }}
                />
              ))}
            </div>
            <input
              className="input mono"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="PIN 4 số (tùy chọn)"
              style={{ width: 150, minHeight: 38 }}
            />
          </div>
          <button type="button" className="btn btn-accent btn-sm" onClick={handleCreateUser}>
            <UserPlus size={15} />
            <span>Tạo User mới & Bắt đầu học</span>
          </button>
        </div>
      </div>
    </div>
  );
}
