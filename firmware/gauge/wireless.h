// Lets a phone or computer reach the gauge without a cable, one way at a time:
//
//   Bluetooth  For the design app. It carries the messages as plain bytes over the
//              common Nordic UART service. A new connection must first send the
//              code shown on the gauge's screen.
//   Wi-Fi      The gauge makes its own password-protected network and serves
//              gauge_tool.html at http://192.168.4.1. That page talks over a
//              WebSocket at /link.
//
// The chosen one comes on each time the gauge starts, and goes off after 3 minutes
// with nobody connected. The choice can only be changed over USB.
//
// The radio work runs on core 0. Drawing only ever touches two queues, so a slow or
// lost phone cannot hold it up.
#pragma once
#include <Arduino.h>
#include <Preferences.h>
#include <WiFi.h>
#include <BLEDevice.h>
#include "host/ble_hs.h"
#include "esp_http_server.h"
#include "esp_mac.h"
#include "freertos/message_buffer.h"
#include "freertos/stream_buffer.h"
#include "web_page.h"

static const uint32_t RADIO_IDLE_MS = 180000;
static const uint32_t CODE_MS = 60000;  // how long a phone has to send the code
static const int CODE_TRIES = 3;
static const size_t AIR_FRAME = 4300;  // the longest message either way

enum Radio : uint8_t { RADIO_OFF, RADIO_WIFI, RADIO_BLUETOOTH };
static const char *const RADIO_NAMES[] = {"off", "wifi", "bluetooth"};

class Wireless : public BLEServerCallbacks, public BLECharacteristicCallbacks {
 public:
  // Set by the wireless task, read by loop().
  volatile Radio mode = RADIO_BLUETOOTH;
  volatile bool running = false, failed = false;
  volatile int phones = 0;
  char network[20] = "", password[16] = "";  // for Wi-Fi
  char id[13] = "";                          // never changes for this board
  volatile bool stayOn = false;              // set by loop() while the gauge is new, so it can always be found

  // `name` is what phones see over Bluetooth. Empty means the usual one.
  bool begin(const char *name) {
    uint8_t mac[6];
    esp_read_mac(mac, ESP_MAC_EFUSE_FACTORY);
    snprintf(id, sizeof id, "%02X%02X%02X%02X%02X%02X", mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    esp_read_mac(mac, ESP_MAC_WIFI_SOFTAP);
    snprintf(network, sizeof network, "Gauge-%02X%02X", mac[4], mac[5]);
    snprintf(wantedName, sizeof wantedName, "%s", name[0] ? name : network);
    serverLock = xSemaphoreCreateMutex();
    return serverLock && xTaskCreatePinnedToCore([](void *me) { ((Wireless *)me)->task(); }, "wireless", 8192, this, 2, &taskHandle, 0) == pdPASS;
  }

  // Requests from loop(). The task does the work.
  void choose(Radio r) {
    wantedMode = r;
    request = NEW_MODE;
  }
  void newPassword() { request = NEW_PASSWORD; }

  bool connected() const { return client >= 0; }

  // Phones see a new name once nobody is connected, so renaming never cuts anyone off.
  void rename(const char *name) {
    portENTER_CRITICAL(&nameLock);
    snprintf(wantedName, sizeof wantedName, "%s", name);
    portEXIT_CRITICAL(&nameLock);
    renamed = true;
  }

  // ---------- the Bluetooth code ----------

  volatile bool moving = false;  // set by loop(). Nobody may connect while the car moves
  bool locked() const { return lockedOut; }
  void askForCode() { codeAsked = true; }
  bool showingCode() const { return client >= 0 && lockedOut && codeAsked; }
  uint32_t code() const { return secret; }
  bool tryCode(uint32_t c) {
    if (!lockedOut || client < 0) return false;
    if (codeAsked && c == secret) {
      lockedOut = false;
      wrongCodes = 0;
      return true;
    }
    wrongCodes = wrongCodes + 1;
    dropAt = millis() | 1;  // let the answer go out first
    return false;
  }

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
    if (mode == RADIO_BLUETOOTH) {
      xTaskNotifyGive(taskHandle);
      return;
    }
    // Never waits: if the server is being stopped, there is nothing to send to.
    if (xSemaphoreTake(serverLock, 0) != pdTRUE) return;
    if (server) {
      pumping = true;
      if (httpd_queue_work(server, pump, this) != ESP_OK) pumping = false;
    }
    xSemaphoreGive(serverLock);
  }

 private:
  enum Request : uint8_t { NOTHING, NEW_MODE, NEW_PASSWORD };
  volatile Request request = NOTHING;
  volatile Radio wantedMode = RADIO_OFF;
  volatile int client = -1;  // a socket for Wi-Fi, a connection number for Bluetooth
  volatile bool resetWanted = false, pumping = false;
  httpd_handle_t server = nullptr;
  StreamBufferHandle_t incoming = nullptr;
  MessageBufferHandle_t outgoing = nullptr;
  char wantedName[MAX_GAUGE_NAME + 1] = "";
  portMUX_TYPE nameLock = portMUX_INITIALIZER_UNLOCKED;
  volatile bool renamed = false;
  SemaphoreHandle_t serverLock = nullptr;  // held while the server is stopped
  Preferences prefs;
  TaskHandle_t taskHandle = nullptr;

  volatile bool lockedOut = false, codeAsked = false;
  volatile uint32_t secret = 0, connectedAt = 0, dropAt = 0;
  volatile int wrongCodes = 0;
  volatile uint16_t packet = 20;  // bytes in one notification
  uint16_t notifyHandle = 0;

  // ---------- turning on and off ----------

  void task() {
    prefs.begin("radio", false);
    uint8_t saved = prefs.getUChar("mode", RADIO_BLUETOOTH);
    mode = saved <= RADIO_BLUETOOTH ? (Radio)saved : RADIO_OFF;
    prefs.getString("password", password, sizeof password);
    uint32_t busyAt = millis();
    start();
    while (true) {
      ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(250));  // flush() wakes it early
      Request r = request;
      request = NOTHING;
      if (r == NEW_MODE) {
        stop();
        mode = wantedMode;
        prefs.putUChar("mode", mode);
        wrongCodes = 0;
        start();
        busyAt = millis();
      } else if (r == NEW_PASSWORD) {
        bool was = running && mode == RADIO_WIFI;
        if (was) stop();
        password[0] = 0;
        prefs.remove("password");
        if (was) start();
        busyAt = millis();
      }
      if (!running) continue;
      if (mode == RADIO_BLUETOOTH) runBluetooth();
      phones = mode == RADIO_WIFI ? WiFi.softAPgetStationNum() : client >= 0 ? 1 : 0;
      if (renamed && mode == RADIO_BLUETOOTH && client < 0) {
        stop();
        start();
        busyAt = millis();
        continue;
      }
      if (phones > 0 || stayOn) busyAt = millis();
      else if (millis() - busyAt > RADIO_IDLE_MS || (mode == RADIO_BLUETOOTH && wrongCodes >= CODE_TRIES)) stop();
    }
  }

  void start() {
    if (mode == RADIO_OFF) {
      failed = false;
      return;
    }
    failed = true;
    if (!incoming) incoming = xStreamBufferCreate(AIR_FRAME * 2, 1);
    if (!outgoing) outgoing = xMessageBufferCreate(AIR_FRAME * 2 + 1024);
    if (!incoming || !outgoing) return;
    if (mode == RADIO_WIFI) startWifi();
    else startBluetooth();
  }

  void stop() {
    bool bluetooth = mode == RADIO_BLUETOOTH && BLEDevice::getInitialized();
    running = false;
    client = -1;
    phones = 0;
    if (bluetooth) {
      BLEDevice::deinit(false);
      return;
    }
    if (mode != RADIO_WIFI) return;
    xSemaphoreTake(serverLock, portMAX_DELAY);
    if (server) httpd_stop(server);
    server = nullptr;
    pumping = false;
    xSemaphoreGive(serverLock);
    WiFi.softAPdisconnect(true);
    WiFi.mode(WIFI_OFF);
  }

  // ---------- Bluetooth ----------

  void startBluetooth() {
    char name[sizeof wantedName];
    renamed = false;
    portENTER_CRITICAL(&nameLock);
    memcpy(name, wantedName, sizeof name);
    portEXIT_CRITICAL(&nameLock);
    if (!BLEDevice::init(name)) return;
    BLEDevice::setMTU(256);
    BLEServer *s = BLEDevice::createServer();
    s->setCallbacks(this);
    s->advertiseOnDisconnect(false);  // runBluetooth() does it
    BLEService *service = s->createService("6e400001-b5a3-f393-e0a9-e50e24dcca9e");
    BLECharacteristic *in = service->createCharacteristic("6e400002-b5a3-f393-e0a9-e50e24dcca9e",
                                                          BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
    BLECharacteristic *out = service->createCharacteristic("6e400003-b5a3-f393-e0a9-e50e24dcca9e", BLECharacteristic::PROPERTY_NOTIFY);
    in->setCallbacks(this);
    service->start();
    BLEAdvertising *ad = BLEDevice::getAdvertising();
    ad->addServiceUUID("6e400001-b5a3-f393-e0a9-e50e24dcca9e");
    ad->setScanResponse(true);  // the name does not fit beside the service id
    BLEDevice::startAdvertising();
    notifyHandle = out->getHandle();
    failed = false;
    running = true;
  }

  void runBluetooth() {
    uint32_t now = millis();
    int c = client;
    if (c < 0) {
      if (wrongCodes < CODE_TRIES && !ble_gap_adv_active()) BLEDevice::startAdvertising();
      return;
    }
    sendQueued(c);
    bool tooSlow = lockedOut && now - connectedAt > CODE_MS;
    if (tooSlow && codeAsked) wrongCodes = wrongCodes + 1;
    if (tooSlow || (lockedOut && moving) || (dropAt && now - dropAt > 500)) {
      dropAt = 0;
      client = -1;
      ble_gap_terminate(c, BLE_ERR_REM_USER_CONN_TERM);
    }
  }

  void sendQueued(int c) {
    static uint8_t data[AIR_FRAME];
    size_t n;
    while (client == c && !resetWanted && (n = xMessageBufferReceive(outgoing, data, sizeof data, 0)) > 0) {
      for (size_t at = 0; at < n && client == c;) {
        size_t part = n - at < packet ? n - at : packet;
        // The phone takes packets at its own pace. Wait for room, but not forever.
        int tries = 0;
        while (client == c) {
          os_mbuf *m = ble_hs_mbuf_from_flat(data + at, part);
          if (m && ble_gatts_notify_custom(c, notifyHandle, m) == 0) break;
          if (++tries > 400) {
            client = -1;
            ble_gap_terminate(c, BLE_ERR_REM_USER_CONN_TERM);
            return;
          }
          vTaskDelay(pdMS_TO_TICKS(5));
        }
        at += part;
      }
    }
  }

  // These three run in the Bluetooth task.
  void onConnect(BLEServer *, ble_gap_conn_desc *d) override {
    if (client >= 0 || moving || !running) {
      ble_gap_terminate(d->conn_handle, BLE_ERR_REM_USER_CONN_TERM);
      return;
    }
    packet = 20;
    secret = esp_random() % 1000000;
    codeAsked = false;
    lockedOut = true;
    dropAt = 0;
    connectedAt = millis();
    resetWanted = true;  // loop() forgets the last phone
    client = d->conn_handle;
  }
  void onDisconnect(BLEServer *, ble_gap_conn_desc *d) override {
    if (client == d->conn_handle) client = -1;
  }
  void onMtuChanged(BLEServer *, ble_gap_conn_desc *, uint16_t mtu) override { packet = mtu > 247 ? 244 : mtu - 3; }

  void onWrite(BLECharacteristic *c, ble_gap_conn_desc *d) override {
    if (d->conn_handle != client) return;
    for (int i = 0; resetWanted && i < 300; i++) vTaskDelay(pdMS_TO_TICKS(10));
    if (!resetWanted) xStreamBufferSend(incoming, c->getData(), c->getLength(), pdMS_TO_TICKS(3000));
  }

  // ---------- Wi-Fi ----------

  void startWifi() {
    WiFi.persistent(false);
    if (!WiFi.mode(WIFI_AP)) return;
    if (strlen(password) < 8) makePassword();  // the radio is on, so the numbers are truly random
    if (!WiFi.softAP(network, password, 6, 0, 2)) {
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
      w.lockedOut = false;  // the Wi-Fi password has done that job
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
