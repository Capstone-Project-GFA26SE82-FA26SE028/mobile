# KDS cảm ứng

Đăng nhập bằng tài khoản `kitchen` đang hoạt động để vào `/kitchen`. Dùng chung phiên đăng nhập và `EXPO_PUBLIC_API_URL` với các phân hệ mobile hiện có; không dùng dữ liệu demo.

## Chức năng tương ứng KDS web

| Chức năng | Vị trí trên mobile |
| --- | --- |
| Chọn trạm bếp, thống kê, đồng hồ, chế độ tập trung | Thanh đầu màn hình |
| Pending → Cooking → Ready, cảnh báo chờ lâu | Bảng món, nút trên thẻ món |
| Nhóm theo đơn, tìm mã đơn/tên món, lọc VIP/chờ lâu, sắp xếp | Bảng món |
| Chi tiết, ghi chú, tùy chọn, các mốc thời gian | Chạm thẻ món hoặc Chi tiết |
| Đổi ưu tiên, làm lại món, hủy món | Chi tiết & thao tác món |
| Kích hoạt đợt phục vụ cho đúng đơn và phiên bàn | Chi tiết món Hold |
| Bắt đầu/hoàn thành nhiều món cùng lúc | Nấu theo mẻ, nhóm riêng theo món và trạm |
| Món đã phục vụ/đã hủy, tra cứu và thao tác lại | Lịch sử |
| Báo hết món/mở bán lại, tìm kiếm và lọc tình trạng | Thực đơn |
| Công thức món/tùy chọn, định lượng, hướng dẫn, tồn kho và số phần còn lại | Công thức trong Thực đơn hoặc Chi tiết |
| Tồn kho đầy đủ, tìm theo mã/tên, lọc mức tồn | Kho NL |

Các nút có vùng chạm tối thiểu 48 px. Điện thoại hiển thị bảng theo chiều dọc; màn hình rộng từ 900 px hiển thị các cột song song. App cho phép xoay màn hình để sử dụng tablet trong bếp. Sau khi đổi cấu hình orientation, cần tạo lại native build để cấu hình có hiệu lực trên thiết bị.

SignalR `/api/hubs/restaurant-staff` cập nhật khi bếp, menu, kho hoặc phục vụ thay đổi; có polling dự phòng 30 giây khi app đang hoạt động. Ghi dữ liệu dùng version từ server, khóa thao tác trong lúc gửi, tải lại khi xung đột; không tự gửi lại mutation. API từ chối quyền 401/403 sẽ ngừng polling của query đó.

## Kiểm tra

```sh
npm run typecheck
npm run test:kds
npm run test:auth
npx expo export --platform android
```

Trước khi nghiệm thu trên thiết bị, chạy backend và thử với tài khoản kitchen có đơn thực tế: chuyển trạng thái rồi kiểm tra waiter nhận món Ready; thử batch, Hold/fire-course, remake, thay đổi tình trạng bán và xung đột phiên bản từ hai thiết bị. Các test tự động kiểm tra hợp đồng API và phiên đăng nhập; chúng không thay thế kiểm thử tích hợp trên thiết bị.
