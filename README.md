# Zalo Bot cho BotKeep

1. Tạo máy chủ Node.js 22 hoặc 24 trên BotKeep. Chọn ZIP và tải nguyên gói này lên. Thư mục gốc chứa package.json. Lệnh cài đặt là npm ci và lệnh chạy là npm start (hoặc node index.js). Chỉ chạy một tiến trình, không dùng Nodemon. Không cần mở cổng web.
2. Trong Secrets, tạo GEMINI_API_KEY bằng khóa từ https://aistudio.google.com/apikey rồi khởi động máy chủ. Có thể bỏ qua để chỉ chơi và nghe nhạc. Mỗi lần đổi khóa, lưu Secret và khởi động lại bot.
3. Khi Console báo có QR, mở Files → data → qr.png trên thiết bị khác rồi dùng Zalo trên điện thoại quét và xác nhận. Nếu QR hết hạn, tải lại ảnh mới. Nếu chỉ có điện thoại, thử lưu ảnh rồi chọn từ thư viện trong màn hình quét QR của Zalo. Không chia sẻ ảnh. Sau khi đăng nhập, bot xóa ảnh và lưu phiên.
4. Từ tài khoản đã quét QR, gửi /api để kiểm tra khóa và chọn tự động một model. /model hoặc /modal liệt kê các lựa chọn từ Google. Gửi /model 2 để chọn số 2 cho tất cả chat. Danh sách không đảm bảo hạn mức. Không dán khóa vào Zalo.
5. Gửi /bat trong từng nhóm muốn mở, /tat để thu quyền. Khi mở, thành viên cũng có thể dùng hạn mức Gemini của bạn. Bot trả lời dưới tên bạn. Mỗi thành viên khác chờ 3 giây giữa các lệnh.

## Lệnh

- /menu xem hướng dẫn.
- /chat on bật trò chuyện riêng cho bạn trong chat hiện tại. Tin nhắn văn bản thường của bạn tại đây sẽ được gửi đến Google Gemini và câu trả lời hiển thị cho cả chat. /chat xem trạng thái. /chat off dừng gửi tự động, giữ ngữ cảnh và vẫn dùng được /ai. /quen xóa ngữ cảnh. Khi khởi động lại hoặc dùng /tat, chế độ liên tục sẽ tắt.
- /ai câu hỏi gửi câu hỏi và tối đa bốn lượt gần nhất của người đó trong chat tới Google. /quen xóa ngữ cảnh trong RAM. Khởi động lại cũng xóa ngữ cảnh.
- /nhac tên bài gửi link iTunes và thử gửi đoạn nghe thử nếu có. Khả năng phát phụ thuộc Zalo.
- /tx mở ván 30 giây trong nhóm hoặc xem thời gian còn lại. /tx tai và /tx xiu chọn hoặc đổi bên. Xỉu 4–10, Tài 11–17. Bộ ba không bên nào thắng. Không dùng tiền. Khởi động lại sẽ hủy ván.

## Bảo mật và sự cố

Giữ thư mục data trên vùng lưu trữ riêng có quyền ghi. data/session.json chứa cookie đăng nhập chưa mã hóa. data/setup.json lưu model và quyền chat. Không chia sẻ, đưa lên Git hay để web phục vụ thư mục này. Nếu triển khai lại làm mất data, cần quét lại QR và mở lại quyền nhóm. Nếu phiên hết hạn, dừng bot, xóa riêng data/session.json rồi chạy lại. Để thu hồi phiên, đăng xuất thiết bị trong Zalo. Nếu nghi lộ API, thu hồi khóa tại Google AI Studio.

zca-js là thư viện không chính thức. Zalo có thể ngắt phiên hoặc hạn chế tài khoản. Nên dùng tài khoản phụ. Nếu lỗi 3000, đóng Zalo Web hoặc tiến trình bot trùng. Nếu lỗi 429, kiểm tra hạn mức Gemini.

Tài liệu triển khai https://botkeep.cloud/docs/zip
