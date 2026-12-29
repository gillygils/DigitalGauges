// Talks to the design app or tools/gauge_tool.html, over USB, Wi-Fi or Bluetooth.
// The messages are described in README.md. Uses no ESP32 code, so it can be
// tested on a PC.
#pragma once
#include <stdarg.h>
#include <stdlib.h>
#include "setup.h"

static const int LINK_VERSION = 6;
static const uint32_t LINK_BLOCK = 4096;
static const uint32_t LINK_TIMEOUT_MS = 3000;

static const size_t MAX_GAUGE_NAME = 24;  // bytes, so it fits in a Bluetooth advertisement

// Cuts spaces from both ends. Returns null if what is left is not 1 to 24 bytes of
// proper UTF-8 without control characters.
static char *cleanName(char *s) {
  while (*s == ' ') s++;
  size_t n = strlen(s);
  while (n && s[n - 1] == ' ') s[--n] = 0;
  if (n < 1 || n > MAX_GAUGE_NAME) return nullptr;
  for (const uint8_t *p = (const uint8_t *)s; *p;) {
    int more = *p < 0x80 ? 0 : *p >= 0xC2 && *p < 0xE0 ? 1 : (*p & 0xF0) == 0xE0 ? 2 : *p >= 0xF0 && *p < 0xF5 ? 3 : -1;
    if (more < 0 || *p < 32 || *p == 127) return nullptr;
    uint32_t c = more ? *p & (0x3F >> more) : *p;
    for (p++; more > 0; more--, p++) {
      if ((*p & 0xC0) != 0x80) return nullptr;
      c = c << 6 | (*p & 0x3F);
    }
    // Hidden control characters, halves of pairs, and codes written longer than needed.
    if ((c >= 0x80 && c < 0xA0) || (c >= 0xD800 && c < 0xE000) || c > 0x10FFFF) return nullptr;
    if ((p[-1] & 0x80) && c < 0x80) return nullptr;
  }
  return s;
}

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
  virtual void demo(bool on) = 0;
  virtual void rename(const char *name) = 0;  // already checked
  virtual void sendScreen() = 0;
  virtual void screen(int edge, int mhz, int drive) = 0;
  virtual void pattern(bool on) = 0;
  virtual void sendRadio() = 0;
  virtual void radio(const char *mode) = 0;
  virtual void newPassword() = 0;
  // Over Bluetooth, nothing works until the code on the gauge's screen is sent.
  virtual bool locked() = 0;
  virtual void askForCode() = 0;  // show it
  virtual bool tryCode(uint32_t code) = 0;
  virtual bool unpackFace(const uint8_t *in, uint32_t size, uint8_t *out, uint32_t outSize) = 0;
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
  enum Kind : uint8_t { FACE, PACKED_FACE, SETUP } kind = FACE;
  uint32_t unpackedSize = 0;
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
    if (kind == SETUP) host.setupArrived(done, size);
    else if (kind == PACKED_FACE) unpackArrived(done);
    else host.faceArrived(done, size);
  }

  void unpackArrived(uint8_t *packed) {
    uint8_t *data = host.faceBuffer(unpackedSize);
    bool good = data && host.unpackFace(packed, size, data, unpackedSize);
    free(packed);
    if (good) {
      host.faceArrived(data, unpackedSize);
    } else if (data) {
      free(data);
      say("@ERROR the face could not be unpacked");
    }
  }

  // Gets ready for a file. The host explains a missing buffer itself.
  void expect(uint8_t *buffer, uint32_t bytes, uint32_t check, Kind what) {
    if (!buffer) return;
    incoming = buffer;
    kind = what;
    size = bytes;
    crc = check;
    received = filled = 0;
    tries = 0;
    say("@READY %u", (unsigned)LINK_BLOCK);
  }

  void command() {
    if (line[0] != '@') return;
    unsigned a = 0, b = 0, c = 0;
    char word[12];
    if (host.locked()) {
      if (sscanf(line, "@CODE %u", &a) == 1) {
        if (host.tryCode(a)) say("@UNLOCKED");
        else say("@ERROR that is not the code on the gauge");
        return;
      }
      if (!strcmp(line, "@HELLO")) {
        host.askForCode();
        say("@LOCKED");
      }
      say("@ERROR the gauge is waiting for the code on its screen");
      return;
    }
    if (!strcmp(line, "@HELLO")) {
      host.describe();
    } else if (sscanf(line, "@SEND %u %x", &a, &b) == 2) {
      if (a < FACE_HEADER || a > MAX_FACE_BYTES) say("@ERROR that face is too big");
      else expect(host.faceBuffer(a), a, b, FACE);
    } else if (sscanf(line, "@SENDZ %u %x %u", &a, &b, &c) == 3) {
      if (a < 2 || a > MAX_FACE_BYTES || c < FACE_HEADER || c > MAX_FACE_BYTES) {
        say("@ERROR that face is too big");
      } else {
        // Asking for the full size now finds a full gauge before anything is sent.
        uint8_t *room = host.faceBuffer(c);
        free(room);
        if (!room) return;
        unpackedSize = c;
        uint8_t *buffer = (uint8_t *)malloc(a);
        if (buffer) expect(buffer, a, b, PACKED_FACE);
        else say("@ERROR the gauge is out of memory");
      }
    } else if (sscanf(line, "@CODE %u", &a) == 1) {
      say("@UNLOCKED");
    } else if (sscanf(line, "@SETUP %u %x", &a, &b) == 2) {
      if (a < 2 || a > MAX_SETUP_BYTES) say("@ERROR that setup is too big");
      else expect((uint8_t *)malloc(a), a, b, SETUP);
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
    } else if (!strncmp(line, "@NAME ", 6)) {
      char *name = cleanName(line + 6);
      if (name) host.rename(name);
      else say("@ERROR a name needs 1 to 24 characters, and accents and symbols count as more than one");
    } else if (sscanf(line, "@DEMO %u", &a) == 1) {
      host.demo(a != 0);
    } else if (!strcmp(line, "@GETSCREEN")) {
      host.sendScreen();
    } else if (sscanf(line, "@SETSCREEN %u %u %u", &a, &b, &c) == 3) {
      // Decimal, unlike the checksum in @SEND.
      if (a > 1 || b < 8 || b > 18 || c > 3) say("@ERROR those screen settings are not allowed");
      else host.screen((int)a, (int)b, (int)c);
    } else if (sscanf(line, "@PATTERN %u", &a) == 1) {
      host.pattern(a != 0);
    } else if (!strcmp(line, "@GETRADIO")) {
      host.sendRadio();
    } else if (sscanf(line, "@SETRADIO %11s", word) == 1) {
      host.radio(word);
    } else if (!strcmp(line, "@NEWPASSWORD")) {
      host.newPassword();
    } else {
      say("@ERROR unknown message");
    }
  }
};
