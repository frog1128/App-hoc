import { CheckCircle2, Download, Smartphone, Upload, Volume2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { AppSettings, CorrectionMode } from '../types';
import { exportBackup, getActiveDB, importBackup, nowIso } from '../lib/db';

interface SettingsPageProps {
  settings: AppSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function SettingsPage({ settings, onRefresh, onToast }: SettingsPageProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [enMin, setEnMin] = useState(settings.daily_plan_config.en_minutes);
  const [zhMin, setZhMin] = useState(settings.daily_plan_config.zh_minutes);
  const [corrMode, setCorrMode] = useState<CorrectionMode>(settings.default_correction_mode);
  const [autoTimer, setAutoTimer] = useState(settings.auto_timer_enabled);
  const [expressive, setExpressive] = useState(settings.voice.expressive_mode);
  const [cloudTts, setCloudTts] = useState(settings.voice.cloud_tts_enabled);
  const [cloudTtsVoice, setCloudTtsVoice] = useState(settings.voice.cloud_tts_voice);
  const [proxyEnabled, setProxyEnabled] = useState(settings.ai_proxy_enabled);
  const [proxyPath, setProxyPath] = useState(settings.ai_proxy_path);
  const [proxyLimit, setProxyLimit] = useState(settings.ai_proxy_daily_limit);
  const [costAck, setCostAck] = useState(settings.ai_proxy_cost_ack);

  const handleSave = async () => {
    if (proxyEnabled && !costAck) {
      onToast('Vui lòng tick xác nhận hiểu rõ chi phí API trước khi bật Backend Proxy.');
      return;
    }
    const db = getActiveDB();
    await db.app_settings.put({
      ...settings,
      daily_plan_config: {
        en_minutes: Math.max(5, enMin),
        zh_minutes: Math.max(5, zhMin),
      },
      default_correction_mode: corrMode,
      auto_timer_enabled: autoTimer,
      voice: {
        ...settings.voice,
        expressive_mode: expressive,
        cloud_tts_enabled: cloudTts,
        cloud_tts_voice: cloudTtsVoice,
      },
      ai_proxy_enabled: proxyEnabled,
      ai_proxy_path: proxyPath.trim() || '/api/ai-tutor',
      ai_proxy_daily_limit: Math.max(1, proxyLimit),
      ai_proxy_cost_ack: costAck,
      updated_at: nowIso(),
    });
    await onRefresh();
    onToast('Đã lưu toàn bộ cài đặt!');
  };

  const handleExport = async () => {
    const payload = await exportBackup(getActiveDB());
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-language-tutor-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Đã tải xuống file sao lưu JSON!');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importBackup(parsed, getActiveDB());
      if (!res.ok) {
        onToast(res.error || 'Lỗi nhập file sao lưu.');
      } else {
        await onRefresh();
        onToast('Đã khôi phục dữ liệu từ file JSON thành công!');
      }
    } catch {
      onToast('File không phải định dạng JSON hợp lệ.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Cài đặt & Sao lưu</h1>
        <p className="page-subtitle">Tùy chỉnh đồng hồ tự chạy, giọng đọc AI, kế hoạch ngày & sao lưu dữ liệu</p>
      </div>

      <div className="card stack-md">
        <h2 className="card-title">Kế hoạch học & Đồng hồ tự tính giờ</h2>
        <div className="grid-2-responsive">
          <div className="field-group">
            <label className="field-label" htmlFor="set-en-min">
              Mục tiêu Tiếng Anh (phút/ngày)
            </label>
            <input
              id="set-en-min"
              type="number"
              min={5}
              max={180}
              className="input"
              value={enMin}
              onChange={(e) => setEnMin(Number(e.target.value))}
            />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="set-zh-min">
              Mục tiêu Tiếng Trung (phút/ngày)
            </label>
            <input
              id="set-zh-min"
              type="number"
              min={5}
              max={180}
              className="input"
              value={zhMin}
              onChange={(e) => setZhMin(Number(e.target.value))}
            />
          </div>
        </div>

        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={autoTimer}
            onChange={(e) => setAutoTimer(e.target.checked)}
          />
          <span>
            <strong>Tự động tính giờ khi bắt đầu học</strong> (tự chạy khi mở bài, tự tạm dừng khi ẩn tab hoặc nghỉ quá 2 phút)
          </span>
        </label>

        <div className="field-group">
          <label className="field-label" htmlFor="set-corr">
            Mức độ sửa lỗi AI mặc định
          </label>
          <select
            id="set-corr"
            className="select"
            value={corrMode}
            onChange={(e) => setCorrMode(e.target.value as CorrectionMode)}
          >
            <option value="strict">Strict Correction (Sửa kỹ mọi lỗi)</option>
            <option value="balanced">Balanced Correction (Cân bằng)</option>
            <option value="fluency">Fluency First (Ưu tiên trôi chảy)</option>
          </select>
        </div>
      </div>

      <div className="card stack-md">
        <div className="row">
          <Volume2 size={18} color="var(--active-accent)" />
          <h2 className="card-title">Giọng đọc AI biểu cảm</h2>
        </div>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={expressive}
            onChange={(e) => setExpressive(e.target.checked)}
          />
          <span>Bật ngắt nghỉ theo ngữ cảnh & lên giọng tự nhiên (0đ trên trình duyệt)</span>
        </label>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cloudTts}
            onChange={(e) => setCloudTts(e.target.checked)}
          />
          <span>
            Dùng Cloud Neural TTS qua Cloudflare Worker (<code>/api/tts</code> — cần đặt secret <code>OPENAI_API_KEY</code>)
          </span>
        </label>
        {cloudTts && (
          <div className="field-group">
            <label className="field-label" htmlFor="set-tts-voice">
              Chất giọng Cloud TTS
            </label>
            <select
              id="set-tts-voice"
              className="select"
              value={cloudTtsVoice}
              onChange={(e) => setCloudTtsVoice(e.target.value)}
            >
              <option value="nova">Nova (Nữ ấm áp, tự nhiên)</option>
              <option value="shimmer">Shimmer (Nữ sáng, rõ chữ)</option>
              <option value="alloy">Alloy (Trung tính, chuyên nghiệp)</option>
              <option value="echo">Echo (Nam trầm, rõ ràng)</option>
            </select>
          </div>
        )}
      </div>

      <div className="card stack-md">
        <h2 className="card-title">Phương thức B — Backend AI Proxy (Tùy chọn)</h2>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={proxyEnabled}
            onChange={(e) => setProxyEnabled(e.target.checked)}
          />
          <span>Bật kết nối AI Proxy (mặc định TẮT = 0 đồng)</span>
        </label>
        {proxyEnabled && (
          <div className="stack-sm">
            <input
              className="input mono"
              value={proxyPath}
              onChange={(e) => setProxyPath(e.target.value)}
              placeholder="/api/ai-tutor"
            />
            <input
              type="number"
              className="input"
              value={proxyLimit}
              onChange={(e) => setProxyLimit(Number(e.target.value))}
              placeholder="Giới hạn lượt gọi / ngày"
            />
            <label className="row" style={{ cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                checked={costAck}
                onChange={(e) => setCostAck(e.target.checked)}
              />
              <span>Tôi hiểu rằng gọi API OpenAI qua Worker sẽ tính phí theo tài khoản OpenAI của tôi.</span>
            </label>
          </div>
        )}
        <button type="button" className="btn btn-accent btn-block" onClick={handleSave}>
          <CheckCircle2 size={16} />
          <span>Lưu cài đặt</span>
        </button>
      </div>

      <div className="card stack-md">
        <h2 className="card-title">Sao lưu & Khôi phục JSON (Schema v2)</h2>
        <div className="row-wrap">
          <button type="button" className="btn btn-sm btn-primary" onClick={handleExport}>
            <Download size={15} />
            <span>Xuất file JSON</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={15} />
            <span>Nhập file JSON</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>
      </div>

      <div className="card stack-sm">
        <div className="row">
          <Smartphone size={18} color="var(--brand-primary)" />
          <h2 className="card-title">Cài app lên màn hình chính iPhone (PWA)</h2>
        </div>
        <p className="card-meta">
          1. Mở link web bằng <strong>Safari</strong> trên iPhone → 2. Chạm biểu tượng{' '}
          <strong>Chia sẻ (Share)</strong> → 3. Chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.
        </p>
      </div>
    </div>
  );
}
