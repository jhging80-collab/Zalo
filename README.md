# Zalo Bot cho BotKeep

1. Tạo máy chủ Node.js 24 bản mới nhất trên BotKeep. Chọn ZIP và tải nguyên gói này lên. Thư mục gốc chứa package.json. Lệnh cài đặt là npm ci và lệnh chạy là npm start (hoặc node index.js). Chỉ chạy một tiến trình, không dùng Nodemon. Không cần mở cổng web.
2. Nếu muốn giữ khóa Gemini sau khi restart, trong Secrets, tạo GEMINI_API_KEY bằng khóa từ https://aistudio.google.com/apikey rồi khởi động máy chủ. Có thể bỏ qua để chỉ chơi và nghe nhạc. Mỗi lần đổi khóa, lưu Secret và khởi động lại bot.
3. Khi Console báo có QR, mở Files → data → qr.png trên thiết bị khác rồi dùng Zalo trên điện thoại quét và xác nhận. Nếu QR hết hạn, tải lại ảnh mới. Nếu chỉ có điện thoại, thử lưu ảnh rồi chọn từ thư viện trong màn hình quét QR của Zalo. Không chia sẻ ảnh. Sau khi đăng nhập, bot xóa ảnh và lưu phiên.
4. Từ tài khoản đã quét QR, gửi /api để kiểm tra khóa và chọn tự động một model. /model hoặc /modal liệt kê các lựa chọn từ Google. Gửi /model 2 để chọn số 2 cho tất cả chat. Danh sách không đảm bảo hạn mức. Nếu chưa có Secret, dùng cách nhập riêng bên dưới.
5. Gửi /bat trong từng nhóm muốn mở, /tat để thu quyền. Khi mở, thành viên cũng có thể dùng hạn mức Gemini của bạn. Bot trả lời dưới tên bạn. Mỗi thành viên khác chờ 3 giây giữa các lệnh.

## V5 · Nhập Gemini API trong Cloud của tôi

Trên tài khoản đã quét QR, mở **Cloud của tôi** trong Zalo. Gửi `/api`, chờ đúng lời nhắc rồi gửi riêng khóa Gemini trong 2 phút. Dùng `/huy` để hủy. Bot thử thu hồi tin và kiểm tra danh sách model của Google. Khóa mới chỉ nằm trong RAM, dùng chung cho các chat đã cấp quyền. Khởi động lại sẽ dùng lại GEMINI_API_KEY nếu đã đặt. Không gửi khóa trong nhóm hay cho người khác. Thu hồi không đảm bảo xóa bản sao đã đồng bộ. Nếu Zalo không hỗ trợ nhận tin Cloud của tôi, dùng Secrets rồi gửi /model.

## V6 · ExnessFlow M5

Giữ thư mục data khi nâng cấp. Cài lại phụ thuộc bằng npm ci rồi chạy npm start. Gửi lại !on ở từng chat muốn nhận tin. Bot không dùng khóa FlowDesk.

- Chủ bot gửi /bat để mở nhóm. Tất cả thành viên nhóm đã mở dùng được !on, !off, !status, chat AI, nhạc và tài xỉu. Thao tác bật hoặc tắt báo áp dụng cho cả nhóm.
- Chủ bot dùng /admin @tên hoặc /unadmin @tên và chọn đúng người từ gợi ý Zalo. Quản trị viên bot được dùng /bat, /tat và điều khiển thông báo của nhóm đó ngay cả khi nhóm đóng. Chỉ chủ bot thay khóa, model chung và quyền quản trị.
- /tat đóng quyền thành viên. Gửi thêm !off để dừng thông báo.
- !on theo dõi cả XAU/USD và BTC/USD. !status xem trạng thái nguồn Binance. !off dừng báo cho chat hiện tại.

Bot chạy độc lập theo quy tắc ExnessFlow M5 tại thời điểm đóng gói. Cấu hình Pro mặc định, offset và hoa hồng bằng 0, spread XAU 0.12 và BTC 8. Không đồng bộ thay đổi trên web, lệnh mô phỏng, thời gian nghỉ hay cài đặt riêng trong trình duyệt. Dữ liệu mạng và thời điểm quét có thể làm tín hiệu khác web. Không cần mở web.

Bot kiểm tra mỗi giây, báo tối đa một lần mỗi vùng khi M1 xác nhận trong 30 giây đầu và đủ điều kiện giao dịch, sổ lệnh, chi phí. Chỉ gửi thông báo, không đặt lệnh. Nếu BotKeep không truy cập được Binance Futures, bot sẽ chờ dữ liệu mới.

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
