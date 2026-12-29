// Unpacks a face sent with @SENDZ (raw deflate). The ESP32 has this code built into
// its ROM. On a PC, use miniz.
#pragma once
#include <stdlib.h>
#include "miniz.h"

// Returns true only if the result is exactly `outSize` bytes.
static bool unpack(const uint8_t *in, size_t inSize, uint8_t *out, size_t outSize) {
  tinfl_decompressor *d = (tinfl_decompressor *)malloc(sizeof(tinfl_decompressor));  // about 11 KB, too big for the stack
  if (!d) return false;
  tinfl_init(d);
  size_t inBytes = inSize, outBytes = outSize;
  tinfl_status s = tinfl_decompress(d, in, &inBytes, out, out, &outBytes, TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF);
  free(d);
  return s == TINFL_STATUS_DONE && outBytes == outSize;
}
