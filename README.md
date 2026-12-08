# Nối Emoji

Game nối hình emoji (thể loại "Pikachu"/Onet) dùng ảnh emoji Apple, gồm 30 vòng và bảng xếp hạng trực tuyến chạy trên Cloudflare.

## Luật chơi (bản nháp 1)

| Hạng mục | Quy định |
| --- | --- |
| Số vòng | 30, vòng 30 là vòng boss (phá đảo) |
| Bàn cờ | 144 quân (16 × 9). Điện thoại cầm dọc thì tự xoay thành 9 × 16 |
| Thời gian | Vòng 1–19: 500 giây mỗi vòng (vòng rối tung 5, 10, 15 có 530 giây). Vòng 20–30: 600 giây mỗi vòng (vòng 20, 25, 30 có 630 giây). Đồng hồ đếm ngược theo giây. Hết giờ là thua. Không có tạm dừng |
| Đường nối | Tối đa 3 đoạn thẳng (2 lần gấp khúc), được đi vòng ra ngoài viền |
| Dồn quân | Từ vòng 2. Vòng 2–9 dồn 4 hướng; vòng 10–29 thêm kiểu dồn vào giữa và tách ra |
| Vòng rối tung | Vòng 5, 10, 15, 20, 25, 30: sau mỗi lần ăn, bàn dồn về 1 hướng ngẫu nhiên (trái, phải, lên, xuống; vòng 30 thêm dồn về tâm), không trùng hướng vừa dồn, không báo trước. Bàn không chọn hướng làm hết sạch nước đi nếu còn hướng khác. Bù thêm 30 giây |
| Chủ đề | Đổi mỗi vòng, lần lượt: Động vật → Đồ ăn → Trái cây & cây cỏ → Thể thao → Xe cộ & đồ vật → Mặt cười, rồi lặp lại. Vòng boss là Mặt cười |
| Số loại emoji | 26 → 31 → 35 → 40 → 44, vòng boss 53 |
| Gợi ý | Miễn phí, phát lại từ đầu mỗi vòng, dư không mang sang vòng sau: vòng 1–9 có 1, vòng 10–15 có 2, vòng 16–30 có 3 |
| Đổi vị trí | Vòng 1 có 5 lượt, mỗi vòng sau +1, cộng dồn. Hết nước đi thì game tự đổi và trừ 1 lượt. Hết lượt mà bàn kẹt là thua |
| Trợ giúp | Ở vòng 5, 8, 10, 13, 15, 18, 20, 21, 25, 27, 30 (11 lượt) game tự chọn ngẫu nhiên 1 trong 7, ra đủ 7 loại rồi mới lặp và không trùng cái đang giữ. Vòng 8, 13, 18, 21, 27 chỉ có thêm trợ giúp, không rối tung, không cộng giây. Giữ cùng lúc tối đa 2: bấm nút Trợ giúp thì chọn cái muốn dùng. +60 giây · Bom emoji · Khiên · Soi bàn · Nối tự do · Robot tự ăn (ăn giúp 4 cặp) · Tắt dồn quân (đến hết vòng). Giữ được 3 vòng tính cả vòng nhận (nhận ở vòng 5 thì dùng đến hết vòng 7), không dùng thì tự mất. Khiên tự bảo vệ suốt 3 vòng, cứu được 1 lần |
| Điểm | Mỗi cặp 10 × số vòng. Xong vòng sớm được +2 điểm cho mỗi giây còn dư |
| Bảng xếp hạng | Top 10, mỗi lượt chơi là một dòng. Xếp theo điểm, bằng điểm thì xét vòng, rồi đến thời gian. Tự làm mới mỗi 5 giây |
| Vinh danh | Hạng 1 đội vương miện nhún nhảy, có hào quang xoay sau huy chương. Hạng 2 và 3 có sao lấp lánh. Bảng chỉ hiện tên và điểm |
| Điện thoại, iPad | Không zoom ở đâu cả (chạm 2 lần, kéo 2 ngón, gõ tên). Nếu máy vẫn lỡ bị phóng to thì game cho chụm 2 ngón để thu nhỏ và hiện lời nhắc. Máy tính vẫn zoom bình thường |

Bàn cờ được tạo "thông thoáng": game giả lập trước nhiều cách chơi và chọn bàn ít bị kẹt, để quỹ đổi vị trí (+1 mỗi vòng) đủ dùng.

## Giao diện

- Nền xám than trung tính, màu sắc chỉ đến từ chính các quân emoji. Một màu nhấn duy nhất (xanh `#0a84ff`) cho nút chính, quân đang chọn và đường nối.
- Dấu hiệu riêng là đường nối gấp khúc: ở logo (cặp 🐶 hai đầu được nối), khi ăn cặp, và ở nền trang chủ (bàn cờ emoji mờ trôi chậm, thỉnh thoảng một cặp sáng lên và được nối).
- Biểu tượng nét mảnh (`js/icons.js`) cho các nút và nhãn. Emoji chỉ dùng cho quân cờ, logo, huy chương và 7 trợ giúp.
- Khoảng cách theo bội số 4px, chữ đậm tối đa 600, không viết hoa cả câu, không dấu chấm than.
- Người dùng bật "giảm chuyển động" trong máy: nền đứng yên, hiệu ứng lặp tắt.

## Cấu trúc thư mục

```
public/                 ← toàn bộ phần web (thư mục Cloudflare sẽ phục vụ)
  index.html
  css/style.css
  js/game.js            ← điều khiển game, giao diện
  js/backdrop.js        ← nền bàn cờ emoji ở trang chủ
  js/icons.js           ← bộ biểu tượng nét mảnh
  js/board.js           ← luật nối, dồn quân, đổi vị trí
  js/config.js          ← số vòng, thời gian, điểm, trợ giúp (chỉnh luật ở đây)
  js/emoji-data.js      ← kho emoji theo chủ đề
  js/leaderboard.js     ← bảng xếp hạng (online hoặc lưu trên máy)
  js/sound.js           ← hiệu ứng âm thanh
functions/api/scores.js ← API bảng xếp hạng (Cloudflare Pages Functions + D1)
schema.sql              ← lệnh tạo bảng trong D1
```

## Số phiên bản (chống trình duyệt dùng file cũ)

Trong `index.html` và trong mọi lệnh `import` của `js/*.js` có đuôi `?v=20261208-2`. Mỗi lần sửa CSS hoặc JS, đổi số này ở **tất cả** các chỗ thành số mới (ví dụ ngày sửa), để trình duyệt của người chơi tải lại trọn bộ file mới, không bị lẫn file cũ với file mới.

## Chạy thử trên máy

```bash
python3 -m http.server 8080 -d public
```

Mở http://localhost:8080. Khi chạy kiểu này chưa có server nên bảng xếp hạng được lưu trên trình duyệt ("Lưu trên máy này"). Muốn nhảy thẳng tới một vòng để thử, thêm `?round=25` vào cuối địa chỉ (chỉ có tác dụng trên localhost).

Muốn thử thật với D1 trên máy, dùng `npx wrangler pages dev public --d1 DB=<id-database>`.

## Đưa lên Cloudflare qua GitHub

1. **Đưa code lên GitHub:** tạo một repo mới (để trống, không tick tạo README), bấm **uploading an existing file** rồi kéo thả vào `public/`, `functions/`, `schema.sql`, `README.md`. Bấm **Commit changes**. Sau này sửa file nào thì upload đè file đó, Cloudflare sẽ tự deploy lại.
2. **Tạo project Pages:** vào Cloudflare Dashboard → **Workers & Pages** → **Create** → chọn **Pages** → **Import an existing Git repository** (hoặc **Connect to Git**), cho phép Cloudflare đọc GitHub rồi chọn repo vừa tạo.
   - Framework preset: **None**
   - Build command: **`exit 0`**
   - Build output directory: **`public`**
3. **Tạo database D1:** vào **Storage & Databases** → **D1** → **Create**, đặt tên `noi-emoji`. Mở database, sang tab **Console**, dán nội dung file `schema.sql` rồi bấm **Execute**.
4. **Gắn D1 vào project:** vào project Pages → **Settings** → **Bindings** → **Add** → **D1 database**. Variable name điền đúng **`DB`**, chọn database `noi-emoji`. Làm cho cả Production và Preview.
5. **Deploy lại:** vào **Deployments**, bấm **Retry deployment** (hoặc push một commit mới) để binding có hiệu lực.
6. **Kiểm tra:** mở trang web. Nếu bảng Top 10 hiện chấm xanh "Trực tuyến · tự cập nhật" là xong.

> Phải deploy qua GitHub (hoặc Wrangler). Nếu kéo-thả thư mục lên Cloudflare thì thư mục `functions/` không chạy, nên bảng xếp hạng sẽ chỉ lưu trên từng máy.

Tuỳ chọn: thêm biến môi trường `SALT` (một chuỗi ngẫu nhiên) trong **Settings → Variables**, dùng để mã hoá địa chỉ IP khi chống gửi điểm dồn dập.

## Đổi luật

Luật chơi nằm trong `public/js/config.js`. Nếu đổi thời gian (`ROUND_SECONDS`, `LATE_ROUND_FROM`, `LATE_ROUND_SECONDS`, `MILESTONE_BONUS_SECONDS`) hoặc các vòng mốc (`MILESTONES`), nhớ sửa các số đó ở đầu `functions/api/scores.js`, vì server dùng chúng để kiểm tra điểm tối đa.

## Chống gian lận (mức cơ bản)

Server sẽ loại các lượt gửi:

- có điểm vượt mức tối đa có thể đạt ở vòng đó;
- có thời gian vô lý, hoặc phá đảo khi chưa đến vòng 30;
- gửi quá nhanh (mỗi IP tối đa 1 lượt mỗi 5 giây).

Đủ dùng khi chơi vui với bạn bè. Nếu muốn tổ chức thi có giải thì cần cho server kiểm tra từng nước đi.

## Lưu ý về hình emoji

Ảnh emoji Apple được tải từ gói `emoji-datasource-apple` qua CDN jsDelivr, và thuộc bản quyền của Apple. Chỉ nên dùng phi thương mại (chơi với bạn bè). Nếu muốn công khai rộng hoặc kiếm tiền, hãy đổi `EMOJI_CDN` trong `public/js/emoji-data.js` sang một bộ emoji mở như Twemoji hoặc Noto. Khi ảnh không tải được, game tự hiện emoji của hệ thống thay thế.
