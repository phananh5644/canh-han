// Service worker của Canh Hạn: mở được app khi mất mạng (dữ liệu xem từ bản lưu trong máy).
// Đổi VERSION mỗi lần sửa giao diện để điện thoại lấy bản mới.
const VERSION = "canh-han-v3-7";
const SHELL = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Không đụng tới lệnh gọi backend (script.google.com) hay bất kỳ trang ngoài nào.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (req.mode === "navigate" || url.pathname.endsWith("/index.html")) {
    // Trang chính: lấy bản mới trên mạng trước. Mất mạng, hoặc mạng chập chờn quá 4 giây, thì mở bản đã lưu.
    // cache: "no-cache" = luôn hỏi lại máy chủ (rẻ, nhờ ETag), để bản mới hiện ngay thay vì chờ 10 phút cache của GitHub Pages.
    const net = fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put("index.html", copy)); }
      return res;
    });
    const fallback = () => caches.match("index.html").then((hit) => hit || net);
    const slow = new Promise((resolve) => setTimeout(resolve, 4000)).then(fallback);
    e.respondWith(Promise.race([net.catch(fallback), slow]));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});

// Thông báo đẩy từ push/worker.mjs. Luôn hiện thông báo (iPhone sẽ khóa push nếu nhận mà không hiện).
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : "" }; }
  // Số trên biểu tượng app = việc đến hạn/quá hạn (iPhone: chỉ khi app đã thêm vào Màn hình chính).
  const soBadge = typeof d.badge === "number" && self.navigator.setAppBadge
    ? (d.badge > 0 ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge()).catch(() => {})
    : Promise.resolve();
  e.waitUntil(Promise.all([soBadge, self.registration.showNotification(d.title || "Canh Hạn", {
    body: d.body || "Có việc sắp tới hạn. Mở app để xem.",
    tag: d.tag || "canh-han",
    icon: "icon-192.png",
    badge: "icon-192.png",
    data: { url: d.url || "./" },
  })]));
});

// Bấm vào thông báo: mở app (hoặc đưa cửa sổ đang mở lên trước).
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus();
    return self.clients.openWindow(target);
  }));
});
