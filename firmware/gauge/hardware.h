// The sensor inputs (ADS1115 chips over I2C) and the CAN port. Both run on core 0
// in their own tasks, so waiting for them never delays drawing.
#pragma once
#include <Arduino.h>
#include <Wire.h>
#include "driver/twai.h"
#include "board_pins.h"
#include "car.h"

// ---------- sensor inputs ----------

static volatile float adcRaw[ADC_INPUTS];     // volts at the ADC pin, NAN if its chip is missing
static volatile float adcSmooth[ADC_INPUTS];
static volatile float adcSmoothMs[ADC_INPUTS];

static bool adcStart(int chip, int pin) {
  // One reading, +/-4.096 V range, 860 a second.
  uint16_t config = 0x8000 | (4 + pin) << 12 | 1 << 9 | 1 << 8 | 7 << 5 | 3;
  Wire.beginTransmission(0x48 + chip);
  Wire.write(1);
  Wire.write(config >> 8);
  Wire.write(config & 0xFF);
  return Wire.endTransmission() == 0;
}

static bool adcRead(int chip, float &volts) {
  Wire.beginTransmission(0x48 + chip);
  Wire.write(0);
  if (Wire.endTransmission() != 0 || Wire.requestFrom((uint8_t)(0x48 + chip), (size_t)2) != 2) return false;
  int hi = Wire.read(), lo = Wire.read();
  volts = (int16_t)(hi << 8 | lo) * 0.000125f;
  return true;
}

static void adcTask(void *) {
  bool present[ADC_CHIPS] = {};
  uint32_t looked = 0, last = millis();
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, 400000);
  Wire.setTimeOut(10);
  while (true) {
    // Look for missing chips once a second, in case one was just plugged in.
    if (!looked || millis() - looked > 1000) {
      looked = millis();
      for (int c = 0; c < ADC_CHIPS; c++)
        if (!present[c]) present[c] = adcStart(c, 0);
    }
    uint32_t now = millis();
    float ms = now - last;
    last = now;
    for (int pin = 0; pin < ADC_PINS; pin++) {
      bool started[ADC_CHIPS];
      for (int c = 0; c < ADC_CHIPS; c++) started[c] = present[c] && adcStart(c, pin);
      vTaskDelay(pdMS_TO_TICKS(3));
      for (int c = 0; c < ADC_CHIPS; c++) {
        int i = c * ADC_PINS + pin;
        float v = NAN;
        if (!started[c] || !adcRead(c, v)) {
          present[c] = false;
          v = NAN;
        }
        adcRaw[i] = v;
        float before = adcSmooth[i], tau = adcSmoothMs[i];
        adcSmooth[i] = isnan(v) || isnan(before) || tau <= 0 ? v : before + (v - before) * (1 - expf(-ms / tau));
      }
    }
  }
}

// ---------- CAN ----------

struct TwaiPort : CanPort {
  bool installed = false;

  bool start(int kbps, bool listenOnly) override {
    twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT((gpio_num_t)PIN_CAN_TX, (gpio_num_t)PIN_CAN_RX,
                                                          listenOnly ? TWAI_MODE_LISTEN_ONLY : TWAI_MODE_NORMAL);
    g.rx_queue_len = 64;
    // 20 steps a bit, read at 80 percent. Every speed here divides evenly.
    twai_timing_config_t timing = TWAI_TIMING_CONFIG_500KBITS();
    timing.quanta_resolution_hz = 0;
    timing.tseg_1 = 15;
    timing.tseg_2 = 4;
    timing.sjw = 3;
    timing.triple_sampling = false;
    timing.brp = kbps == 83 ? 48 : kbps == 33 ? 120 : 80000 / 20 / kbps;
    twai_filter_config_t all = TWAI_FILTER_CONFIG_ACCEPT_ALL();
    if (twai_driver_install(&g, &timing, &all) != ESP_OK) return false;
    installed = true;
    if (twai_start() == ESP_OK) return true;
    stop();
    return false;
  }
  void stop() override {
    if (!installed) return;
    twai_stop();
    twai_driver_uninstall();
    installed = false;
  }
  bool send(const CanFrame &f) override {
    twai_message_t m = {};
    m.identifier = f.id;
    m.extd = f.extended;
    m.ss = 1;  // try once, so an unanswered request cannot flood the bus
    m.data_length_code = f.len;
    memcpy(m.data, f.data, 8);
    return twai_transmit(&m, 0) == ESP_OK;
  }
  bool receive(CanFrame &f, TickType_t wait) {
    twai_message_t m;
    if (!installed) {
      vTaskDelay(wait);
      return false;
    }
    if (twai_receive(&m, wait) != ESP_OK || m.rtr) return false;
    f.id = m.identifier;
    f.extended = m.extd;
    f.len = m.data_length_code > 8 ? 8 : m.data_length_code;
    memcpy(f.data, m.data, 8);
    return true;
  }
  uint32_t errors() override {
    twai_status_info_t s;
    return installed && twai_get_status_info(&s) == ESP_OK ? s.bus_error_count : 0;
  }
  bool working() override {
    twai_status_info_t s;
    if (!installed) return true;
    return twai_get_status_info(&s) == ESP_OK && s.state == TWAI_STATE_RUNNING;
  }
};

static TwaiPort canPort;
static Car car(canPort);
static SemaphoreHandle_t carLock = nullptr;  // hold it to use `car`

static void carTask(void *) {
  static CanFrame batch[32];
  while (true) {
    // Only this task and a new setup touch the port, and a new setup holds the lock.
    int n = 0;
    xSemaphoreTake(carLock, portMAX_DELAY);
    while (n < 32 && canPort.installed && canPort.receive(batch[n], 0)) n++;
    uint32_t now = millis();
    for (int i = 0; i < n; i++) car.receive(batch[i], now);
    car.tick(now);
    xSemaphoreGive(carLock);
    if (n < 32) vTaskDelay(1);
  }
}

static bool startHardware() {
  for (int i = 0; i < ADC_INPUTS; i++) {
    adcRaw[i] = NAN;
    adcSmooth[i] = NAN;
    adcSmoothMs[i] = 0;
  }
  carLock = xSemaphoreCreateMutex();
  return carLock && xTaskCreatePinnedToCore(adcTask, "adc", 4096, nullptr, 3, nullptr, 0) == pdPASS &&
         xTaskCreatePinnedToCore(carTask, "can", 4096, nullptr, 4, nullptr, 0) == pdPASS;
}
