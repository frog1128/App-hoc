# My Language Tutor (v2) — Tiếng Anh & Tiếng Trung

Ứng dụng học Tiếng Anh (CEFR A1–C2) và Tiếng Trung (HSK 1–6) tối ưu cho **iPhone (PWA) & Máy tính**, tích hợp **AI Tutor giọng biểu cảm**, **đồng hồ tự tính giờ**, **chế độ nhiều User / đối chiếu Team nhỏ**, và **đồng bộ tiến độ PC ↔ iPhone** qua Cloudflare Workers + KV.

## Tính năng nổi bật (v2)
- **Giọng đọc AI biểu cảm (0đ):** Tự động ưu tiên giọng Neural / Natural / Siri Enhanced có sẵn trên thiết bị, tách cụm câu và ngắt nghỉ theo ngữ cảnh dấu câu (`,`, `.`, `?`, `!`) kèm tùy chọn Cloud Neural TTS (`/api/tts`).
- **Đồng hồ tự tính giờ:** Tự động đếm khi bắt đầu học, tự tạm dừng khi ẩn tab hoặc nghỉ quá 2 phút, tự lưu tiến độ mỗi phút thực học (không làm tròn ảo).
- **Quản lý nhiều User & Đối chiếu Team nhỏ:** Tạo nhiều hồ sơ thành viên tách biệt, xem bảng xếp hạng / đối chiếu theo Hôm nay, 7 ngày, Tổng phút và Chuỗi ngày.
- **Đồng bộ PC ↔ iPhone:**
  - **Cách 1 (Tự động qua Cloudflare KV — 0đ):** Nhập chung `Mã Nhóm` + `PIN` để Đẩy/Tải tiến độ giữa PC và iPhone.
  - **Cách 2 (Không cần cấu hình):** Bấm **Tạo & Copy Mã Sync (`MLT2:...`)** rồi dán sang thiết bị kia.

## Cài đặt & Chạy local
```bash
npm install
npm run dev
```

## Deploy lên Cloudflare Workers (1 phút)
```bash
npm run build
npx wrangler deploy
```

### Bật đồng bộ Cloud PC ↔ iPhone & Team (Cloudflare KV miễn phí)
1. Tạo KV namespace:
   ```bash
   npx wrangler kv namespace create TUTOR_SYNC
   ```
2. Mở `wrangler.toml`, bỏ comment 3 dòng `[[kv_namespaces]]` và dán `id` vừa nhận được.
3. Deploy lại:
   ```bash
   npm run deploy
   ```

### (Tùy chọn) Bật giọng Cloud Neural TTS & AI Tutor API trực tiếp
```bash
npx wrangler secret put OPENAI_API_KEY
```
Sau đó bật trong mục **Cài đặt** của ứng dụng.

## Kho từ vựng Tiếng Anh CEFR A1–C2 & Nguồn dữ liệu mở
Bộ từ vựng Tiếng Anh tích hợp sẵn **9.220 từ** đầy đủ theo 6 cấp độ CEFR (bao phủ 100% Oxford 3000 & Oxford 5000 cùng từ vựng C2 nâng cao), kèm phiên âm IPA, loại từ, nghĩa tiếng Việt, câu ví dụ và phân loại chủ đề:
- **A1**: 910 từ • **A2**: 1.116 từ • **B1**: 1.349 từ • **B2**: 2.354 từ • **C1**: 2.252 từ • **C2**: 1.239 từ

Ghi nhận nguồn dữ liệu mở (Attribution):
- [TDict](https://github.com/pyhyper/TDict) by `pyhyper` (MIT License with Attribution)
- [English–Vietnamese Dictionary](https://github.com/skypediacode/english-vietnamese-dictionary) (CC BY-SA 4.0)
- [Open Language Profiles — CEFR-J & Octanove C1/C2](https://github.com/openlanguageprofiles/olp-en-cefrj) (TUFS CEFR-J / Octanove Labs, CC BY-SA 4.0)

