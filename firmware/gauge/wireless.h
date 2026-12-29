// Lets a phone or computer reach the gauge over Wi-Fi, without a cable.
//
// The gauge makes its own password-protected network and serves gauge_tool.html
// at http://192.168.4.1. That page talks over a WebSocket at /link, with the same
// messages as USB.
//
// Wi-Fi is off until it is turned on over USB. After that it comes on each time the
// gauge starts, and goes off after 3 minutes with nobody connected.
//
// The Wi-Fi work runs on core 0. Drawing only ever touches two queues, so a slow or
// lost phone cannot hold it up.
#pragma once
#include <Arduino.h>
#include <Preferences.h>
#include <WiFi.h>
#include "esp_http_server.h"
#include "esp_mac.h"
#include "freertos/message_buffer.h"
#include "freertos/stream_buffer.h"
#include "web_page.h"

static const uint32_t WIFI_IDLE_MS = 180000;
static const size_t AIR_FRAME = 4300;  // the longest message either way

class Wireless {
 public:
  // Set by the wireless task, read by loop().
  volatile bool startsOn = false, running = false, failed = false;
  volatile int phones = 0;
  char name[20] = "", password[16] = "";

  bool begin() {
    serverLock = xSemaphoreCreateMutex();
    return serverLock && xTaskCreatePinnedToCore([](void *me) { ((Wireless *)me)->task(); }, "wireless", 6144, this, 2, nullptr, 0) == pdPASS;
  }

  // Requests from loop(). The task does the work.
  void turn(bool on) { request = on ? TURN_ON : TURN_OFF; }
  void newPassword() { request = NEW_PASSWORD; }

  bool connected() const { return client >= 0; }

  // Call from loop() before read(). True means a new page has connected and
  // anything half received from the last one must be forgotten.
  bool restarted() {
    if (!resetWanted) return false;
    xStreamBufferReset(incoming);
    xMessageBufferReset(outgoing);
    resetWanted = false;
    return true;
  }
  size_t read(uint8_t *out, size_t most) { return incoming ? xStreamBufferReceive(incoming, out, most, 0) : 0; }

  // Queues one line. Drops it if the phone has stopped listening.
  void send(const char *line, size_t n) {
    if (client >= 0 && outgoing) xMessageBufferSend(outgoing, line, n, 0);
  }
  // Call from loop() to send what is queued.
  void flush() {
    if (client < 0 || pumping || xMessageBufferIsEmpty(outgoing)) return;
    // Never waits: if the server is being stopped, there is nothing to send to.
    if (xSemaphoreTake(serverLock, 0) != pdTRUE) return;
    if (server) {
      pumping = true;
      if (httpd_queue_work(server, pump, this) != ESP_OK) pumping = false;
    }
    xSemaphoreGive(serverLock);
  }

 private:
  enum Request : uint8_t { NOTHING, TURN_ON, TURN_OFF, NEW_PASSWORD };
  volatile Request request = NOTHING;
  volatile int client = -1;
  volatile bool resetWanted = false, pumping = false;
  httpd_handle_t server = nullptr;
  StreamBufferHandle_t incoming = nullptr;
  MessageBufferHandle_t outgoing = nullptr;
  SemaphoreHandle_t serverLock = nullptr;  // held while the server is stopped
  Preferences prefs;

  // ---------- turning on and off ----------

  void task() {
    prefs.begin("wifi", false);
    startsOn = prefs.getBool("on", false);
    uint8_t mac[6];
    esp_read_mac(mac, ESP_MAC_WIFI_SOFTAP);
    snprintf(name, sizeof name, "Gauge-%02X%02X", mac[4], mac[5]);
    prefs.getString("password", password, sizeof password);
    uint32_t busyAt = millis();
    if (startsOn) start();
    while (true) {
      vTaskDelay(pdMS_TO_TICKS(250));
      Request r = request;
      request = NOTHING;
      if (r == TURN_ON || r == TURN_OFF) {
        startsOn = r == TURN_ON;
        prefs.putBool("on", startsOn);
        if (startsOn && !running) start();
        if (!startsOn) stop();
        busyAt = millis();
      } else if (r == NEW_PASSWORD) {
        bool was = running;
        stop();
        password[0] = 0;
        prefs.remove("password");
        if (was) start();
        busyAt = millis();
      }
      if (!running) continue;
      phones = WiFi.softAPgetStationNum();
      if (phones > 0) busyAt = millis();
      else if (millis() - busyAt > WIFI_IDLE_MS) stop();
    }
  }

  void start() {
    failed = true;
    if (!incoming) incoming = xStreamBufferCreate(AIR_FRAME * 2, 1);
    if (!outgoing) outgoing = xMessageBufferCreate(AIR_FRAME * 2 + 1024);
    if (!incoming || !outgoing) return;
    WiFi.persistent(false);
    if (!WiFi.mode(WIFI_AP)) return;
    if (strlen(password) < 8) makePassword();  // the radio is on, so the numbers are truly random
    if (!WiFi.softAP(name, password, 6, 0, 2)) {
      stop();
      return;
    }
    httpd_config_t c = HTTPD_DEFAULT_CONFIG();
    c.core_id = 0;
    c.stack_size = 6144;
    c.max_open_sockets = 4;
    c.lru_purge_enable = true;
    c.send_wait_timeout = 3;
    c.keep_alive_enable = true;
    c.global_user_ctx = this;
    c.global_user_ctx_free_fn = [](void *) {};
    c.close_fn = closed;
    if (httpd_start(&server, &c) != ESP_OK) {
      server = nullptr;
      stop();
      return;
    }
    httpd_uri_t page = {};
    page.uri = "/";
    page.method = HTTP_GET;
    page.handler = servePage;
    httpd_uri_t link = {};
    link.uri = "/link";
    link.method = HTTP_GET;
    link.handler = serveLink;
    link.is_websocket = true;
    if (httpd_register_uri_handler(server, &page) != ESP_OK || httpd_register_uri_handler(server, &link) != ESP_OK) {
      stop();
      return;
    }
    failed = false;
    running = true;
  }

  void stop() {
    running = false;
    client = -1;
    phones = 0;
    xSemaphoreTake(serverLock, portMAX_DELAY);
    if (server) httpd_stop(server);
    server = nullptr;
    pumping = false;
    xSemaphoreGive(serverLock);
    WiFi.softAPdisconnect(true);
    WiFi.mode(WIFI_OFF);
  }

  void makePassword() {
    static const char LETTERS[] = "abcdefghjkmnpqrstuvwxyz23456789";  // none that look alike
    int i = 0;
    while (i < 10) {
      uint32_t r = esp_random() & 31;
      if (r < sizeof LETTERS - 1) password[i++] = LETTERS[r];
    }
    password[i] = 0;
    prefs.putString("password", password);
  }

  // ---------- the web server's own task ----------

  static Wireless &self(httpd_handle_t h) { return *(Wireless *)httpd_get_global_user_ctx(h); }

  static esp_err_t servePage(httpd_req_t *r) {
    httpd_resp_set_type(r, "text/html; charset=utf-8");
    httpd_resp_set_hdr(r, "Content-Encoding", "gzip");
    httpd_resp_set_hdr(r, "Cache-Control", "no-store");
    return httpd_resp_send(r, (const char *)WEB_PAGE, sizeof WEB_PAGE);
  }

  // Other websites open on the phone must not be able to control the gauge.
  static bool allowed(httpd_req_t *r) {
    char origin[80];
    size_t n = httpd_req_get_hdr_value_len(r, "Origin");
    if (n == 0) return true;  // not a browser
    if (n >= sizeof origin || httpd_req_get_hdr_value_str(r, "Origin", origin, sizeof origin) != ESP_OK) return false;
    static const char *const OURS[] = {"http://192.168.4.1", "http://localhost", "https://localhost", "capacitor://localhost",
                                       "http://127.0.0.1"};
    for (const char *o : OURS) {
      size_t k = strlen(o);
      if (!strncmp(origin, o, k) && (origin[k] == 0 || origin[k] == ':')) return true;
    }
    return false;
  }

  static esp_err_t serveLink(httpd_req_t *r) {
    Wireless &w = self(r->handle);
    int fd = httpd_req_to_sockfd(r);
    if (r->method == HTTP_GET) {  // a page has just connected
      if (!allowed(r)) return ESP_FAIL;
      int old = w.client;
      w.client = -1;
      if (old >= 0 && old != fd) httpd_sess_trigger_close(r->handle, old);
      // Wait for loop() to forget the last page. Saving a face can keep it busy for a while.
      w.resetWanted = true;
      for (int i = 0; w.resetWanted && i < 1500; i++) vTaskDelay(pdMS_TO_TICKS(10));
      if (w.resetWanted) return ESP_FAIL;
      w.client = fd;
      return ESP_OK;
    }
    static uint8_t data[AIR_FRAME];
    httpd_ws_frame_t f = {};
    if (httpd_ws_recv_frame(r, &f, 0) != ESP_OK || f.len > sizeof data) return ESP_FAIL;
    f.payload = data;
    if (f.len && httpd_ws_recv_frame(r, &f, f.len) != ESP_OK) return ESP_FAIL;
    if (fd != w.client) return ESP_FAIL;
    if (f.type != HTTPD_WS_TYPE_TEXT && f.type != HTTPD_WS_TYPE_BINARY && f.type != HTTPD_WS_TYPE_CONTINUE) return ESP_OK;
    if (!f.len) return ESP_OK;
    return xStreamBufferSend(w.incoming, data, f.len, pdMS_TO_TICKS(15000)) == f.len ? ESP_OK : ESP_FAIL;
  }

  static void pump(void *me) {
    Wireless &w = *(Wireless *)me;
    static uint8_t data[AIR_FRAME];
    size_t n;
    w.pumping = false;  // anything queued from now on asks again
    while (w.client >= 0 && (n = xMessageBufferReceive(w.outgoing, data, sizeof data, 0)) > 0) {
      httpd_ws_frame_t f = {};
      f.final = true;
      f.type = HTTPD_WS_TYPE_TEXT;
      f.payload = data;
      f.len = n;
      int fd = w.client;
      if (httpd_ws_send_frame_async(w.server, fd, &f) != ESP_OK) {
        w.client = -1;
        httpd_sess_trigger_close(w.server, fd);
      }
    }
  }

  static void closed(httpd_handle_t h, int fd) {
    Wireless &w = self(h);
    if (w.client == fd) w.client = -1;
    close(fd);
  }
};

static Wireless wireless;

// Collects printed text and sends it a line at a time.
class AirPrint : public Print {
 public:
  size_t write(uint8_t c) override {
    if (used < sizeof line) line[used++] = c;
    else tooLong = true;
    if (c == '\n') {
      if (!tooLong) wireless.send(line, used);
      used = 0;
      tooLong = false;
    }
    return 1;
  }
  size_t write(const uint8_t *p, size_t n) override {
    for (size_t i = 0; i < n; i++) write(p[i]);
    return n;
  }

 private:
  char line[AIR_FRAME];
  size_t used = 0;
  bool tooLong = false;
};
