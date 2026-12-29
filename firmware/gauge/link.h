// Talks to the design app or tools/gauge_tool.html, over USB or Wi-Fi.
// The messages are described in README.md. Uses no ESP32 code, so it can be
// tested on a PC.
#pragma once
#include <stdarg.h>
#include <stdlib.h>
#include "setup.h"

static const int LINK_VERSION = 3;
static const uint32_t LINK_BLOCK = 4096;
static const uint32_t LINK_TIMEOUT_MS = 3000;

// What the link asks the rest of the program to do.
struct LinkHost {
  virtual void send(const char *text) = 0;
  virtual void describe() = 0;                              // answer HELLO
  virtual uint8_t *faceBuffer(uint32_t size) = 0;           // null if there is no room
  virtual void faceArrived(uint8_t *data, uint32_t size) = 0;  // now owns the buffer
  virtual void setupArrived(uint8_t *data, uint32_t size) = 0;  // now owns the buffer
  virtual void sendSetup() = 0;
  virtual void live(bool on) = 0;
  virtual void watch(bool on) = 0;
  virtual void show(int slot) = 0;
  virtual void remove(int slot) = 0;
  virtual void night(bool on) = 0;
  virtual void lost(bool on) = 0;
  virtual void sendWifi() = 0;
  virtual void wifi(bool on) = 0;
  virtual void newPassword() = 0;
};

class Link {
 public:
  explicit Link(LinkHost &h) : host(h) {}

  bool receiving() const { return incoming != nullptr; }

  void say(const char *format, ...) {
    char text[160];
    va_list a;
    va_start(a, format);
    vsnprintf(text, sizeof text, format, a);
    va_end(a);
    host.send(text);
  }

  // Give it whatever has arrived. `now` is a millisecond clock.
  void feed(const uint8_t *p, size_t n, uint32_t now) {
    if (n) lastByte = now;
    while (n) {
      if (incoming) {
        uint32_t want = blockSize() + 4, take = want - filled;
        if (take > n) take = n;
        memcpy(block + filled, p, take);
        filled += take;
        p += take;
        n -= take;
        if (filled == want) finishBlock();
      } else {
        char c = (char)*p++;
        n--;
        if (c == '\n') {
          line[length] = 0;
          if (!overflow) command();
          length = 0;
          overflow = false;
        } else if (c != '\r') {
          if (length < sizeof line - 1) line[length++] = c;
          else overflow = true;
        }
      }
    }
  }

  // Forgets anything half received, for when a different page connects.
  void reset() {
    free(incoming);
    incoming = nullptr;
    length = 0;
    overflow = false;
  }

  // Asks again for a block that never finished, and gives up after a few tries.
  void tick(uint32_t now) {
    if (!incoming || now - lastByte < LINK_TIMEOUT_MS) return;
    lastByte = now;
    if (++tries > 3) {
      cancel("the transfer stopped");
      return;
    }
    filled = 0;
    say("@RETRY %u", (unsigned)(received / LINK_BLOCK));
  }

 private:
  LinkHost &host;
  char line[80];
  size_t length = 0;
  bool overflow = false;
  uint8_t *incoming = nullptr;  // from malloc
  bool isSetup = false;
  uint32_t size = 0, received = 0, crc = 0, filled = 0, lastByte = 0;
  int tries = 0;
  uint8_t block[LINK_BLOCK + 4];

  uint32_t blockSize() const { return size - received < LINK_BLOCK ? size - received : LINK_BLOCK; }

  void cancel(const char *why) {
    uint8_t *was = incoming;
    incoming = nullptr;
    free(was);
    say("@ERROR %s", why);
  }

  void finishBlock() {
    uint32_t n = blockSize();
    filled = 0;
    unsigned index = received / LINK_BLOCK;
    if (crc32Of(block, n) != read32(block + n)) {
      if (++tries > 3) cancel("too many damaged blocks");
      else say("@RETRY %u", index);
      return;
    }
    tries = 0;
    memcpy(incoming + received, block, n);
    received += n;
    say("@OK %u", index);
    if (received < size) return;
    uint8_t *done = incoming;
    incoming = nullptr;
    if (crc32Of(done, size) != crc) {
      free(done);
      say("@ERROR the file arrived damaged");
      return;
    }
    if (isSetup) host.setupArrived(done, size);
    else host.faceArrived(done, size);
  }

  // Gets ready for a file. The host explains a missing buffer itself.
  void expect(uint8_t *buffer, uint32_t bytes, uint32_t check, bool setup) {
    if (!buffer) return;
    incoming = buffer;
    isSetup = setup;
    size = bytes;
    crc = check;
    received = filled = 0;
    tries = 0;
    say("@READY %u", (unsigned)LINK_BLOCK);
  }

  void command() {
    if (line[0] != '@') return;
    unsigned a = 0, b = 0;
    if (!strcmp(line, "@HELLO")) {
      host.describe();
    } else if (sscanf(line, "@SEND %u %x", &a, &b) == 2) {
      if (a < FACE_HEADER || a > MAX_FACE_BYTES) say("@ERROR that face is too big");
      else expect(host.faceBuffer(a), a, b, false);
    } else if (sscanf(line, "@SETUP %u %x", &a, &b) == 2) {
      if (a < 2 || a > MAX_SETUP_BYTES) say("@ERROR that setup is too big");
      else expect((uint8_t *)malloc(a), a, b, true);
    } else if (!strcmp(line, "@GETSETUP")) {
      host.sendSetup();
    } else if (sscanf(line, "@LIVE %u", &a) == 1) {
      host.live(a != 0);
    } else if (sscanf(line, "@WATCH %u", &a) == 1) {
      host.watch(a != 0);
    } else if (sscanf(line, "@SHOW %u", &a) == 1) {
      host.show((int)a);
    } else if (sscanf(line, "@DELETE %u", &a) == 1) {
      host.remove((int)a);
    } else if (sscanf(line, "@NIGHT %u", &a) == 1) {
      host.night(a != 0);
    } else if (sscanf(line, "@LOST %u", &a) == 1) {
      host.lost(a != 0);
    } else if (!strcmp(line, "@GETWIFI")) {
      host.sendWifi();
    } else if (sscanf(line, "@SETWIFI %u", &a) == 1) {
      host.wifi(a != 0);
    } else if (!strcmp(line, "@NEWPASSWORD")) {
      host.newPassword();
    } else {
      say("@ERROR unknown message");
    }
  }
};
