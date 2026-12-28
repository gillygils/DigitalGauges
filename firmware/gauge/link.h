// Talks to the design app or tools/send_face.html over the USB serial port.
// The messages are described in README.md. Uses no ESP32 code, so it can be
// tested on a PC.
#pragma once
#include <stdarg.h>
#include <stdlib.h>
#include "face.h"

static const int LINK_VERSION = 1;
static const uint32_t LINK_BLOCK = 4096;
static const uint32_t LINK_TIMEOUT_MS = 3000;

// What the link asks the rest of the program to do.
struct LinkHost {
  virtual void send(const char *text) = 0;
  virtual void describe() = 0;                              // answer HELLO
  virtual uint8_t *faceBuffer(uint32_t size) = 0;           // null if there is no room
  virtual void faceArrived(uint8_t *data, uint32_t size) = 0;  // now owns the buffer
  virtual void faceCancelled(uint8_t *data) = 0;
  virtual void show(int slot) = 0;
  virtual void remove(int slot) = 0;
  virtual void night(bool on) = 0;
  virtual void lost(bool on) = 0;
};

class Link {
 public:
  explicit Link(LinkHost &h) : host(h) {}

  bool receiving() const { return face != nullptr; }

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
      if (face) {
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

  // Asks again for a block that never finished, and gives up after a few tries.
  void tick(uint32_t now) {
    if (!face || now - lastByte < LINK_TIMEOUT_MS) return;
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
  uint8_t *face = nullptr;
  uint32_t size = 0, received = 0, crc = 0, filled = 0, lastByte = 0;
  int tries = 0;
  uint8_t block[LINK_BLOCK + 4];

  uint32_t blockSize() const { return size - received < LINK_BLOCK ? size - received : LINK_BLOCK; }

  void cancel(const char *why) {
    uint8_t *was = face;
    face = nullptr;
    host.faceCancelled(was);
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
    memcpy(face + received, block, n);
    received += n;
    say("@OK %u", index);
    if (received < size) return;
    uint8_t *done = face;
    face = nullptr;
    if (crc32Of(done, size) != crc) {
      host.faceCancelled(done);
      say("@ERROR the face arrived damaged");
      return;
    }
    host.faceArrived(done, size);
  }

  void command() {
    if (line[0] != '@') return;
    unsigned a = 0, b = 0;
    if (!strcmp(line, "@HELLO")) {
      host.describe();
    } else if (sscanf(line, "@SEND %u %x", &a, &b) == 2) {
      if (a < FACE_HEADER || a > MAX_FACE_BYTES) {
        say("@ERROR that face is too big");
        return;
      }
      uint8_t *buffer = host.faceBuffer(a);
      if (!buffer) return;
      size = a;
      crc = b;
      received = filled = 0;
      tries = 0;
      face = buffer;
      say("@READY %u", (unsigned)LINK_BLOCK);
    } else if (sscanf(line, "@SHOW %u", &a) == 1) {
      host.show((int)a);
    } else if (sscanf(line, "@DELETE %u", &a) == 1) {
      host.remove((int)a);
    } else if (sscanf(line, "@NIGHT %u", &a) == 1) {
      host.night(a != 0);
    } else if (sscanf(line, "@LOST %u", &a) == 1) {
      host.lost(a != 0);
    } else {
      say("@ERROR unknown message");
    }
  }
};
