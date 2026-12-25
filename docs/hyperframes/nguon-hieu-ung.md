# Nguồn hiệu ứng và tài nguyên miễn phí: lấy gì, tránh gì?

> **Ngày:** 24/12/2026 · **Kết luận:** nên lấy, nhưng **chuyển từng món sang composition React của mình**, không import hàng loạt. Nguồn hợp nhất là thư viện React của **cinetic** (MIT). Block có sẵn của HyperFrames phần lớn vướng license GSAP.
> **Trạng thái:** bước 1 (thử nhỏ) đã làm ngày 25/12/2026 và **đạt**: có thêm chuyển cảnh **Cross fall** và kiểu chữ **Ink line** (mục 8). Cùng ngày làm phần chuyển cảnh và kiểu chữ của bước 2: thêm 4 chuyển cảnh và 2 kiểu chữ (mục 9). Nền, template M8 và âm thanh chưa làm. Số liệu ở mục 2–4 lấy từ bản clone ngày 24/12/2026: hyperframes `10def70`, cinetic `3f7836b`, gl-transitions `938f483`.

## 1. Điều kiện để một hiệu ứng dùng được trong ReelPilot

1. **Preview = render** (`ke-hoach-v3.md`, nguyên tắc 3): hiệu ứng phải chạy trong `src/stage` qua shim, để `StagePlayer` và export ra giống nhau. Vì vậy hiệu ứng ffmpeg (`xfade`, `lut3d`, `noise`…) **không hợp**: chúng chỉ có ở export.
2. **Tính theo frame**: hình ở frame N chỉ phụ thuộc N. Không dùng `requestAnimationFrame`, CSS animation tự chạy hay `Math.random()`.
3. **Chạy được bằng GPU phần mềm**: export đang dùng `--no-browser-gpu` (README mục 5, điểm 21).
4. **License cho phép đóng gói vào một công cụ**, không chỉ cho phép "dùng trong video". Nhiều nguồn miễn phí chỉ cho vế sau.

## 2. Tóm tắt các nguồn

| Nguồn | Có gì | License | Dùng cho ReelPilot |
| :--- | :--- | :--- | :--- |
| [cinetic](https://github.com/Leonxlnx/cinetic) (kit) | 178 component React theo frame: chữ, chuyển cảnh, camera, nền, hiệu ứng, UI | MIT (mã); logo và âm thanh có điều khoản riêng | ✅ **Nguồn chính** (mục 3) |
| [HyperFrames registry](https://github.com/heygen-com/hyperframes) | 213 block, 239 component HTML | Apache-2.0, **nhưng phần lớn chạy bằng GSAP** | ⚠️ Lấy ý tưởng, viết lại; không chép nguyên (mục 4) |
| [GL Transitions](https://github.com/gl-transitions/gl-transitions) | Khoảng 500 shader chuyển cảnh | Ghi theo từng file: hầu hết MIT, 2 file BSD | ⏳ Để sau: cần đưa hai clip video vào WebGL, chưa rõ tốc độ với GPU phần mềm |
| [Kenney](https://kenney.nl/support) | Hiệu ứng âm thanh (click, UI) | CC0, không cần ghi công | ✅ Đóng gói được |
| [Kevin MacLeod](https://incompetech.com/music/royalty-free/licenses/) | Nhạc nền | CC BY 4.0 | ✅ Được, **bắt buộc ghi công** (mục 5) |
| [Mixkit](https://mixkit.co/license/) | Nhạc, hiệu ứng âm thanh | License riêng | ❌ Hiệu ứng âm thanh bị cấm phân phối "in a tool or template"; nhạc phải đọc thêm User Terms |
| [Pixabay](https://pixabay.com/en/service/license/), [Pexels](https://help.pexels.com/hc/de-de/articles/900005880463) | Ảnh, video, nhạc | License riêng | ❌ Không được phân phối lại file gốc như một kho tài nguyên |
| [Film-Luts](https://github.com/YahiaAngelo/Film-Luts) | Gần 300 LUT màu phim | Ghi MIT, nhưng README nói tác giả **không sở hữu** các LUT | ❌ Nguồn gốc quyền không rõ |
| [xfade-easing](https://github.com/scriptituk/xfade-easing) | Chuyển cảnh cho ffmpeg | MIT | ❌ Trái điều kiện 1 |

## 3. cinetic: nguồn hợp nhất

cinetic là bộ skill làm video ra mắt sản phẩm, cùng loại video với ReelPilot. Component của nó viết bằng React và `useCurrentFrame()`, đúng mô hình của `src/stage`.

**Mức tương thích với shim** (đếm theo import, gồm cả import gián tiếp):

| | Số component đủ API |
| :--- | :--- |
| Shim hiện tại | 3 / 178 |
| Thêm `interpolate`, `Easing`, `spring` | **104 / 178** |

74 component còn lại cần thêm thứ khác: `staticFile`, `@remotion/noise`, `simple-icons`, `lucide-react`, `three`… Đủ API **chưa có nghĩa là render đúng**; từng món vẫn phải thử.

**Cách lấy:** nguyên tắc 4 của V3 là không thêm API Remotion vào composition. Vì vậy khi chuyển một component, thay ba hàm trên bằng hàm thuần trong `shared/motion`, không mở rộng shim. Hàm đó **tự viết**, không chép mã nguồn Remotion (license riêng). Giữ dòng bản quyền MIT của cinetic ở đầu file.

**Nên thử trước:**

| Nhóm | Ứng viên (đủ API sau khi có 3 hàm) | ReelPilot đang có | Gắn vào |
| :--- | :--- | :--- | :--- |
| Chuyển cảnh | `CrossFall`, `Shove`, `VelocityCut`, `DotIris`, `TileFlood`, `GlitchCut` | cut, push, whip, zoom, blur, iris | `transitionKinds` (`shared/motion/edit.ts`) |
| Chữ | `InkLine`, `RiseLine`, `BlurSweep`, `ScrambleType`, `WordTicker` | word-rise, mask-reveal, blur-resolve, typewriter, number-ticker… | `textAnimations` (`shared/motion/text.ts`) |
| Nhấn mạnh | `LightSweep`, `PenMarks`, `RingBurst`, `ShimmerText` | circle, underline, spotlight, ripple… | `graphicKinds` (`shared/motion/graphics.ts`) |
| Nền | `TechGrid`, `HairlineGrid`, `OrbitLines` | màu đơn, gradient | nền sân khấu (`shared/motion/schema.ts`) |

Ngoài mã, nên đọc phần hướng dẫn của cinetic về nhịp cắt, 2 giây mở đầu và cách nối cảnh để cải thiện AI director và template M8.

## 4. HyperFrames registry: vì sao không chép nguyên

- **GSAP.** 177/213 block và gần như toàn bộ component dùng GSAP. GSAP miễn phí, nhưng [license](https://gsap.com/community/standard-license/) cấm dùng trong "tools that allow users to build visual animations without code" theo hướng cạnh tranh với công cụ dựng animation của Webflow. ReelPilot **có editor trực quan**, nên nằm gần vùng cấm này. License Apache-2.0 của HyperFrames không thay đổi điều khoản của GSAP. Muốn dùng thì xin Webflow đồng ý bằng văn bản trước.
- **Khác mô hình.** Block là trang HTML có timeline GSAP riêng, không phải component React. `StagePlayer` không phát được chúng, nên preview và export sẽ lệch nhau.
- **36 block không dùng GSAP** (`aurora`, `mesh-gradient`, `godrays`, `liquid-metal`…) là shader **WebGPU**. Export đang dùng GPU phần mềm, nên phải thử trước khi tính tới.

**Vẫn có ích để tham khảo thiết kế**, nhất là cho template **data** (M12 bước 3): `data-chart`, `bar-chart-race`, `animated-bar-chart`, `conic-progress-ring`, `world-map`; và cho template **làm đẹp**: `before-after-wipe`, `comparison-split`. Viết lại bằng React và hàm thuần, không chép timeline GSAP.

Bộ spike ở `spike-phase0/` có dùng GSAP. Đó chỉ là mã thử nghiệm, không nằm trong app.

## 5. Âm thanh

> **Đã chọn cách khác (25/12/2026):** nhạc và hiệu ứng được tạo bằng mã, cộng với nhạc người dùng tự tải lên, xem mục 11. Các nguồn dưới đây chỉ cần tới nếu muốn thêm nhạc có nhạc cụ thật.

- **Hiệu ứng âm thanh:** bắt đầu bằng gói CC0 của Kenney. Danh mục `sfx-catalogue.json` của cinetic có 52 âm thanh, nhưng chỉ 18 là của Kenney; 34 còn lại là Mixkit, không đóng gói được.
- **Nhạc nền:** danh mục `music-shortlist.json` của cinetic có 39 bản, chỉ **8 bản CC BY 4.0** (Kevin MacLeod: Brain Dance, Limit 70, Newer Wave, Digital Lemonade, Inspired, Hypnothis, Rising Tide, Presenterator). 31 bản còn lại là Mixkit.
- **Ghi công:** nếu video dùng nhạc CC BY, bộ đăng bài (M13 B) nên tự chèn dòng ghi công vào phần mô tả, vì đó là nơi người dùng chép ra khi đăng.
- **Cách khác:** cho người dùng tải nhạc của họ lên và tự chịu trách nhiệm về quyền sử dụng.

## 6. Quy tắc khi thêm một tài nguyên

Mỗi hiệu ứng, bản nhạc hay âm thanh lấy từ ngoài phải có một mục trong `THIRD_PARTY_NOTICES.md` ở gốc repo: tên, nguồn (URL và commit), license kèm nguyên văn, ngày kiểm tra, dùng ở file nào. **Thiếu license thì không nhận.** Hiệu ứng mới cần test như mọi graphic khác, và phải so preview với export.

## 7. Đề xuất thứ tự

1. ✅ **Thử nhỏ (25/12/2026):** chuyển 1 chuyển cảnh (`CrossFall`) và 1 kiểu chữ (`InkLine`), render bằng HyperFrames và so với `StagePlayer`. Đạt, xem mục 8.
2. ✅ **Xong (25/12/2026):** chuyển cảnh và kiểu chữ trong bảng mục 3 (xem mục 9), 3 nền và việc gắn vào các template M8 (xem mục 10).
3. ✅ **Xong (25/12/2026):** nhạc nền và hiệu ứng âm thanh cho M9, tạo bằng mã, tự nhỏ lại khi có giọng đọc (xem mục 11).
4. **Biểu đồ** cho template data (M12 bước 3), tham khảo thiết kế từ HyperFrames registry.
5. **GL Transitions và shader WebGPU:** chỉ xét khi export chạy trên máy có GPU ổn định.

**Cần chủ dự án quyết định:** có muốn hỏi Webflow về GSAP không (nếu không thì coi như không dùng GSAP).

> Phần license là cách đọc điều khoản của người viết, không phải tư vấn pháp lý.

## 8. Kết quả bước 1 (25/12/2026)

**Đã thêm:** chuyển cảnh `fall` (Cross fall, 0,4 s) và kiểu chữ `ink-line` (Ink line). Cả hai tự xuất hiện trong editor vì panel đọc từ `transitionKinds` và `textAnimations`; Ink line cũng nằm trong danh sách kiểu chữ AI director được chọn.

**So preview với export:** một video 5,8 s (174 khung, 2 clip, 3 lần Cross fall, chữ căn giữa hai dòng, căn trái, căn phải, label và caption), so 87 khung chẵn giữa `StagePlayer` và MP4 do HyperFrames xuất.

| | PSNR thấp nhất | Lệch trung bình lớn nhất trong một ô 48×40 px |
| :--- | :--- | :--- |
| Cross fall + Ink line | 31,0 dB | 12/255 |
| Mốc: Blur dissolve + Word rise (có sẵn) | 30,9 dB | 12/255 |

Hai hiệu ứng mới lệch ngang mức hiệu ứng có sẵn. Chỗ lệch nhất là khung không có chuyển cảnh, nên nhiều khả năng do nén và màu của MP4. Footage thử là ảnh tĩnh, để chỉ đo hiệu ứng; test tìm đúng khung hình (`hyperframes-seek`) chạy riêng và qua.

**Bài học cho bước 2:**

- **Chuyển ý tưởng, không chép component.** cinetic nhận hai cảnh hoặc một dòng chữ; ReelPilot tính kiểu cho từng lớp và cho chữ xuống dòng. Phần giữ lại là các con số (thời lượng, độ phóng, đường cong), nên con số 104/178 ở mục 3 chỉ là gợi ý. Hai món này **không cần** `interpolate`, `Easing` hay `spring`.
- **Phải thử nhiều kiểu căn.** `InkLine` gốc chỉ cho dòng căn giữa. Với chữ căn phải, từ mới rơi ra ngoài lề; vì vậy chỉ dòng căn giữa không có hộp nền mới trượt về giữa.
- **Nhịp phải theo thời lượng chữ của mình:** 6 khung mỗi từ thay vì 9, và tối đa 1,5 s cho cả câu.
- Bộ lọc của lớp giờ nằm ở một chỗ (`src/stage/components/layer-look.tsx`), nên chuyển cảnh sau đổi độ sáng hay độ mờ mà không phải sửa bốn nơi.

**Chưa kiểm tra:** thao tác trong editor thật (cần `.env` và database).

## 9. Bước 2, phần chuyển cảnh và kiểu chữ (25/12/2026)

| Món của cinetic | Kết quả | Khác bản gốc |
| :--- | :--- | :--- |
| `Shove` | ✅ **Strip shove** (0,6 s, trái/phải) | Cảnh mới lộ ra sau 4 dải và thu nhẹ về cỡ thật, không trượt vào, để không hở nền |
| `VelocityCut` | ✅ **Speed cut** (0,4 s, 4 hướng) | Phóng to vừa đủ theo độ dịch, vì video kín khung sẽ hở mép khi dịch |
| `TileFlood` | ✅ **Tile flood** (1 s) | Không có lớp vật thể giữ ở trên |
| `GlitchCut` | ✅ **Glitch** (0,27 s, 8 trạng thái) | Bỏ trạng thái lưới mosaic |
| `BlurSweep` | ✅ **Blur sweep** | Chữ không dịch ngang, tối đa 1,5 s |
| `ScrambleType` | ✅ **Scramble** | Ký tự thay thế rộng gần bằng chữ thật và nằm đúng chỗ của nó, nên dòng không giật; giữ nguyên dấu tiếng Việt |
| `RiseLine` | ❌ Bỏ | Gần như trùng `mask-reveal` |
| `DotIris` | ❌ Bỏ | Trùng `iris`, chỉ khác tốc độ mở |
| `WordTicker` | ❌ Bỏ | Chỉ giữ 3 từ cuối nên không đọc được cả câu; bỏ điểm đó thì thành Ink line |

**So preview với export:** hai video 4 s, so **mọi khung** (247), có chữ tiếng Việt, ba kiểu căn và label.

| | PSNR thấp nhất | Lệch trung bình lớn nhất trong một ô 48×40 px |
| :--- | :--- | :--- |
| Shove, Speed cut, Blur sweep | 31,6 dB | 13/255 |
| Tile flood, Glitch, Speed cut, Scramble | 28,9 dB | 19/255 (một khung Glitch tách màu; các khung khác tối đa 14) |

**Cách làm:** mã chuyển cảnh nằm trong `src/stage/compositions/transitions.ts`. Dải, tách màu và mặt nạ hình là SVG trong `layer-look.tsx`, dùng chung cho export, preview và ảnh thu nhỏ; mỗi lớp vẫn chỉ có **một** thẻ `<video>`.

**Lưu ý khi dùng:** Glitch nhấp nháy nhanh, chỉ nên dùng một lần trong một video. Scramble hợp nhãn ngắn, không hợp câu dài.

**Chưa kiểm tra:** thao tác và ảnh thu nhỏ trong editor thật, tốc độ phát preview trên máy yếu, và khung dọc 9:16 (mới có test cho Tile flood).

## 10. Bước 2, phần nền và template (25/12/2026)

| Món của cinetic | Kết quả | Khác bản gốc |
| :--- | :--- | :--- |
| `HairlineGrid` | ✅ **Grid** | Trôi chậm 1 px mỗi khung; không có ô màu nhảy và không vẽ dần từ giữa |
| `TechGrid` | ✅ **Blueprint** | Đứng yên; thêm lưới nhỏ bên trong để khác hẳn Grid; đường liền, không có vòng tròn |
| `OrbitLines` | ✅ **Orbits** | Hai vòng tròn xoay vào chỗ trong 1 giây đầu rồi xoay chậm |

Nền là trường `backdropPattern` (mặc định `none`, nên dữ liệu đã lưu không đổi), chọn ở **Style → Pattern**. Mã nằm trong `src/shared/motion/backdrop.ts`: chỉ là các lớp CSS trên màu nền, nét tối hoặc sáng tùy màu nền. Slide và end card dùng cùng nền này nên cũng có họa tiết.

| Template | Chuyển cảnh | Kiểu chữ | Nền |
| :--- | :--- | :--- | :--- |
| Launch video | Zoom → **Cross fall** | Word rise | **Orbits** |
| Feature demo | Push | Mask reveal → **Ink line** | **Grid** |
| Social ad | Whip → **Speed cut** | Keyword swap | Không |
| Walkthrough | Blur dissolve | Blur resolve → **Blur sweep** | Không |

Clip đã áp template từ trước giữ nguyên như cũ; chỉ lần áp mới dùng bộ này.

**So preview với export**, mỗi 3 khung so một, dựng bằng chính `applyTemplate`:

| | PSNR thấp nhất | Lệch trung bình lớn nhất trong một ô |
| :--- | :--- | :--- |
| Launch, 16:9 | 34,7 dB | 12/255 |
| Feature demo, 16:9, nền sáng | 33,1 dB | 13/255 |
| Social ad, 9:16 | 36,7 dB | 8/255 |
| Walkthrough với Blueprint, 9:16 | 36,1 dB | 14/255 |

**Lỗi cũ tìm thấy và đã sửa:** khi export, chuyển cảnh giữa các đoạn của một clip được tính từ mốc đã làm tròn theo khung, còn preview dùng mốc chính xác. Với mốc cắt lẻ, hai bên của chuyển cảnh lệch nhau tới nửa khung: Push hở một khe đen gần 1/10 bề ngang, Cross fall và Speed cut lệch thấy được. Giờ cả hai dùng mốc chính xác (`PartLayer` trong `FootageStage.tsx`). Các lần thử ở mục 8 và 9 dùng mốc chẵn nên không lộ ra lỗi này.

**Tốc độ export:** nền làm chậm thêm khoảng 7–8% (đo một lần: Feature demo 55,9 → 60,2 s, Launch 151,6 → 162,7 s, bốn bản chạy cùng lúc). Launch chậm hơn hẳn Feature demo ngay cả khi không có nền; nhiều khả năng do ống kính "cinematic", chưa đo riêng.

**Chưa kiểm tra:** thao tác trong editor thật (cần `.env` và database), và tốc độ phát preview trên máy yếu.

## 11. Bước 3: nhạc nền, hiệu ứng âm thanh và lemo-opuscar (25/12/2026)

### Đã làm

- **4 bản nhạc** dài 32–53 giây, phát lặp: Glow (ấm, dâng dần), Drive (nhanh), Breeze (nhẹ, vui), Focus (tĩnh, không trống). **7 hiệu ứng:** whoosh, swoosh, glitch, click, key, pop, chime.
- Tất cả do `npm run sounds` tạo ra từ `scripts/sounds/`, không dùng bản thu của ai, nên video **không cần ghi công**. Muốn thay bằng nhạc thật: đặt file cùng tên vào `public/audio/music/` rồi sửa độ dài trong `src/shared/motion/sound.ts`.
- **Tab Sound** trong editor: chọn nhạc, tải nhạc riêng (20 MB, 10 phút), âm lượng, nhỏ lại khi có giọng đọc, bật hiệu ứng.
- **Hiệu ứng tự bám hình:** chuyển cảnh mạnh có tiếng gió, click và phím có tiếng riêng, thẻ thông tin có "pop", end card có chuông. Chuyển cảnh mềm (Cross fall, Blur, Iris) không có tiếng.
- **Template:** Launch dùng Glow, Feature demo dùng Breeze, Social ad dùng Drive, Walkthrough dùng Focus. Nhạc người dùng tải lên và âm lượng đã chỉnh được giữ nguyên.
- **Nhiều clip:** các clip liền nhau cùng bản nhạc thì nhạc chạy liền qua chỗ nối.

### Đo được

| | Kết quả |
| :--- | :--- |
| Export: lệch giữa tiếng và mốc đặt | 0 ms (2 video, 9 tiếng) |
| Export có giọng đọc: độ lớn, đỉnh | −14,8 LUFS, −1,5 dBFS (đích −14 LUFS) |
| Preview (Chrome không giao diện): lệch trung vị, lớn nhất | 27–77 ms, 104 ms |
| Editor thật với dữ liệu giả | chọn nhạc, áp template, hoàn tác và phát đều đúng |

### Lemo-Opuscar dùng được gì

[lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar) (commit `439b98a`) là skill cho Claude Code để tự viết phim ngắn bằng mã, theo 99 phong cách. **License chia theo loại file:** mã trong `core/` là MIT; mọi file Markdown (`DIRECTOR.md`, `TECHNIQUE.md`, `STYLE.md`) là **CC BY-NC**, và license ghi rõ đưa vào sản phẩm thương mại thì phải mua bản quyền.

| Phần | Dùng được không | Ghi chú |
| :--- | :--- | :--- |
| `core/audio/sfx.py` | ✅ đã dùng | Công thức của 5 hiệu ứng, viết lại bằng TypeScript |
| `core/render/mux.sh` | ✅ đã học cách làm | Đưa video về −14 LUFS và chặn đỉnh dưới −1 dB |
| `core/audio/sampler.py` + thư viện nhạc cụ | Để sau | 97 nhạc cụ thu thật, có cả đàn tranh, CC0 hoặc CC BY. Dùng để làm lại 4 bản nhạc cho hay hơn; phải tải 70–400 MB mỗi bộ, và bản CC BY phải ghi công |
| `core/render/readcheck.mjs` | ✅ đã dùng | Quy tắc tính thời gian đọc, xem mục 12 |
| `core/tts` (Kokoro) | Chưa | Chạy máy mình, miễn phí, nhưng theo tài liệu của họ chỉ có hướng dẫn tiếng Anh và tiếng Trung |
| 99 `STYLE.md`, `DIRECTOR.md`, `TECHNIQUE.md` | ❌ trong sản phẩm | Không chép vào prompt của AI director nếu chưa mua bản quyền |
| Cả skill, chạy trong Claude Code | ✅ ngoài sản phẩm | License cho làm phim của mình, kể cả phim thương mại, ví dụ video giới thiệu ReelPilot |

### Chưa kiểm tra

- **Chưa ai nghe thử.** Nhạc và hiệu ứng mới được kiểm tra bằng số đo (độ lớn, dải tần, chỗ nối vòng lặp), không phải bằng tai.
- Tải nhạc lên qua storage thật và lưu vào database (cần `.env`); phần chuẩn hóa âm lượng đã có test riêng.
- Nhạc người dùng tải lên nằm trong từng clip, nên một video nhiều clip phải tải lên từng clip và nhạc sẽ đổi ở chỗ nối.

## 12. Cảnh báo chữ hiện quá nhanh (25/12/2026)

**Quy tắc:** chữ cần đứng trên màn hình ít nhất **1 giây + số ký tự ÷ 15** (không tính dấu cách; chữ Trung, Nhật, Hàn chia cho 4,5). Tốc độ đọc lấy từ `readcheck.mjs` của Lemo-Opuscar (MIT). Bản gốc cộng 1,5 giây; ta cộng 1 giây, vì với 1,5 giây thì chính các độ dài mặc định của ta cũng bị báo.

**Tính thời gian chữ thật sự nhìn thấy được:** đoạn liền nhau dài nhất, bỏ phần bị slide hoặc end card che và phần sau khi video đã hết. Kiểu Keyword swap phải chờ tới từ cuối, Scramble phải chờ chữ hiện xong. Clip có bản dịch thì lấy ngôn ngữ cần lâu nhất. Bỏ qua chữ được giọng đọc đọc lên và thanh chương.

| Chỗ | Có gì |
| :--- | :--- |
| Timeline | Dấu đồng hồ đỏ trên khối chữ; nút "3 too quick to read" mở lần lượt từng chỗ |
| Tab Text, Graphics | Dấu trong danh sách; dưới "On screen for" ghi đang có mấy giây, cần mấy giây, và nút kéo dài cho đủ |
| Template | Slide mở đầu và end card dài thêm khi tên dài |
| AI | Chữ và nhãn AI thêm vào được kéo dài cho đủ đọc, tới món kế tiếp cùng lớp; không đụng vào chữ người dùng tự đặt |
| Timeline câu chuyện | Mốc thời gian đứng lâu hơn khi nhiều chữ, trong phạm vi chương của nó |

Chỉ cảnh báo, không chặn export. Mã nằm trong `src/shared/motion/reading.ts` và `components/reading-hint.tsx`.

**Giới hạn:** không tính việc nhiều chữ hiện cùng lúc; không báo ở trang ghép nhiều clip; template nấu ăn chưa tự chia thời gian theo độ dài chữ, chỉ báo.
