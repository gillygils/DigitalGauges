// Keeps faces in the "faces" part of flash, in 8 slots of 1.25 MB.
//
// A new face always goes into a free slot, and its first block is written last.
// If power is lost halfway, that slot is ignored and the old faces still work.
#pragma once
#include <Arduino.h>
#include <Preferences.h>
#include "esp_heap_caps.h"
#include "esp_partition.h"
#include "face.h"

static const int SLOTS = 8;

class FaceStore {
 public:
  bool begin() {
    part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, (esp_partition_subtype_t)0x40, "faces");
    if (!part || part->size < SLOTS * MAX_FACE_BYTES) return false;
    prefs.begin("gauge", false);
    for (int i = 0; i < SLOTS; i++) scan(i);
    return true;
  }

  bool used(int slot) const { return slot >= 0 && slot < SLOTS && sizes[slot] > 0; }
  const char *name(int slot) const { return names[slot]; }

  // The slot to show at startup, or -1 if there are no faces.
  int chosen() {
    int slot = prefs.getInt("slot", 0);
    return used(slot) ? slot : next(slot);
  }
  void choose(int slot) {
    if (prefs.getInt("slot", -1) != slot) prefs.putInt("slot", slot);
  }
  int next(int slot) const {
    for (int i = 1; i <= SLOTS; i++) {
      int s = (slot + i + SLOTS) % SLOTS;
      if (used(s)) return s;
    }
    return -1;
  }
  bool hasRoom() const { return freeSlot() >= 0; }

  // Reads a face into PSRAM. The caller frees it.
  uint8_t *load(int slot, uint32_t &size) const {
    if (!used(slot)) return nullptr;
    size = sizes[slot];
    uint8_t *p = (uint8_t *)heap_caps_malloc(size, MALLOC_CAP_SPIRAM);
    if (p && esp_partition_read(part, slot * MAX_FACE_BYTES, p, size) != ESP_OK) {
      free(p);
      p = nullptr;
    }
    return p;
  }

  // Saves a checked face, replacing any older one with the same name.
  // Returns the slot, or -1.
  int save(const uint8_t *data, uint32_t size, const char *faceName) {
    int slot = freeSlot();
    if (slot < 0) return -1;
    uint32_t base = slot * MAX_FACE_BYTES;
    // Flash is written from internal memory, because PSRAM cannot be read while flash is busy.
    static uint8_t block[4096];
    const uint32_t CHUNK = 65536;
    for (uint32_t at = 0; at < size; at += CHUNK) {
      if (esp_partition_erase_range(part, base + at, CHUNK) != ESP_OK) return -1;
      delay(1);
    }
    for (uint32_t at = (size - 1) / sizeof block * sizeof block;; at -= sizeof block) {
      uint32_t n = size - at < sizeof block ? size - at : sizeof block;
      memset(block, 0xFF, sizeof block);
      memcpy(block, data + at, n);
      if (esp_partition_write(part, base + at, block, sizeof block) != ESP_OK) return -1;
      if (esp_partition_read(part, base + at, block, n) != ESP_OK || memcmp(block, data + at, n)) return -1;
      if (at == 0) break;
      if (at / sizeof block % 16 == 0) delay(1);
    }
    for (int i = 0; i < SLOTS; i++)
      if (i != slot && used(i) && !strcmp(names[i], faceName)) remove(i);
    sizes[slot] = size;
    snprintf(names[slot], sizeof names[slot], "%s", faceName);
    return slot;
  }

  void remove(int slot) {
    if (!used(slot)) return;
    esp_partition_erase_range(part, slot * MAX_FACE_BYTES, 4096);
    sizes[slot] = 0;
  }

 private:
  const esp_partition_t *part = nullptr;
  Preferences prefs;
  uint32_t sizes[SLOTS] = {};
  char names[SLOTS][40] = {};

  int freeSlot() const {
    for (int i = 0; i < SLOTS; i++)
      if (!used(i)) return i;
    return -1;
  }

  void scan(int slot) {
    uint8_t head[FACE_HEADER];
    sizes[slot] = 0;
    if (esp_partition_read(part, slot * MAX_FACE_BYTES, head, sizeof head) != ESP_OK) return;
    uint32_t size = read32(head + 8);
    if (memcmp(head, "DGF1", 4) || size < FACE_HEADER || size > MAX_FACE_BYTES) return;
    sizes[slot] = size;
    uint8_t *data = load(slot, size);
    Face *face = new Face;
    if (data && !FaceReader().read(data, size, *face)) snprintf(names[slot], sizeof names[slot], "%s", face->name);
    else sizes[slot] = 0;
    delete face;
    free(data);
  }
};
