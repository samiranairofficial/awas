/*
 * AWAS device firmware for ESP-Mosaico (ESP32-S31).
 *
 * A thin sensor box: it sends every reading to the AWAS backend and shows
 * whatever the backend decides. All flood logic lives on the server.
 *
 *   ToF module          -> water level (distance_mm)
 *   Interaction module  -> light (power cut), PIR (greeting), left pad (language),
 *                          right pad (help), six LEDs (level colour)
 *   Screen              -> level, next step, countdown, language + HELP buttons
 *   Speaker, motor      -> offline-capable siren and haptic alerts
 */

#include <math.h>
#include <stdio.h>
#include <string.h>

#include "awas_config.h"
#include "bsp/esp_mosaico.h"
#include "esp_codec_dev.h"
#include "esp_check.h"
#include "esp_event.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include "driver/jpeg_encode.h"
#include "linux/videodev2.h"
#include "mosaico_module_camera.h"
#include "mosaico_module_interact.h"
#include "mosaico_module_mgr.h"
#include "mosaico_module_tof.h"
#include "nvs_flash.h"
#include "bsp/button.h"

static const char *TAG = "awas";

/* ------------------------------------------------------------------ state */

typedef struct {
    /* Sensors (written by sensor task) */
    bool tof_ok;
    int distance_mm;
    bool interact_ok;
    bool cam_ok;
    int light;
    bool motion;
    /* One-shot events for the next POST */
    bool ev_motion;
    bool ev_help;
    bool ev_talk;  /* push-to-talk requested */
    bool listening;
    int ev_touch; /* -1 none, 0..3 language */
    /* Backend reply (written by network task) */
    bool online;
    bool wifi_up;
    char level[12];
    char hazard[8];
    char lang[4];
    bool siren;
    bool power_out;
    char color[8];
    char title[24];
    char line[96];
    char sub[48];
    float water_cm;
    bool have_water;
    uint32_t reply_seq;
    int speech_seq;      /* latest clip available on the backend */
    int speech_played;   /* last clip this device played */
} awas_state_t;

static awas_state_t s_state = {
    .ev_touch = -1,
    .level = "SAFE",
    .hazard = "flood",
    .lang = "ms",
    .color = "#16a34a",
    .title = "AWAS",
    .line = "Connecting to backend...",
};
static SemaphoreHandle_t s_lock;
static volatile uint32_t s_buzz_until; /* motor runs until this time (ms) */

#define LOCK() xSemaphoreTake(s_lock, portMAX_DELAY)
#define UNLOCK() xSemaphoreGive(s_lock)

static const char *LANG_CODES[4] = {"ms", "zh", "ta", "en"};

static int lang_index(const char *code)
{
    for (int i = 0; i < 4; i++) {
        if (strcmp(code, LANG_CODES[i]) == 0) {
            return i;
        }
    }
    return 0;
}

static uint32_t now_ms(void)
{
    return (uint32_t)(esp_timer_get_time() / 1000);
}

/* Short haptic pulse; the main loop switches the motor off at the deadline. */
static void buzz(uint32_t ms)
{
    s_buzz_until = now_ms() + ms;
    bsp_motor_set(true);
}

static uint32_t parse_hex_color(const char *hex, uint32_t fallback)
{
    if (!hex || hex[0] != '#' || strlen(hex) < 7) {
        return fallback;
    }
    return (uint32_t)strtoul(hex + 1, NULL, 16);
}

/* ------------------------------------------------------------------ wifi */

typedef struct {
    const char *ssid;
    const char *pass;
    const char *url;
} awas_network_t;

static const awas_network_t s_networks[] = AWAS_NETWORKS;
#define NETWORK_COUNT (sizeof(s_networks) / sizeof(s_networks[0]))
static volatile int s_net_index;
static int s_connect_failures;
static char s_server_url[96];       /* URL in use; starts as the network's configured URL */
static esp_ip4_addr_t s_local_ip;   /* our address, used to scan neighbours for the backend */

static void use_configured_url(void)
{
    strlcpy(s_server_url, s_networks[s_net_index].url, sizeof(s_server_url));
}

/* Quick GET to see whether an AWAS backend answers at this address. */
static bool backend_answers(const char *url)
{
    esp_http_client_config_t config = {.url = url, .method = HTTP_METHOD_GET, .timeout_ms = 400};
    esp_http_client_handle_t client = esp_http_client_init(&config);
    if (!client) {
        return false;
    }
    esp_err_t err = esp_http_client_perform(client);
    int status = esp_http_client_get_status_code(client);
    esp_http_client_cleanup(client);
    return err == ESP_OK && status == 200;
}

/* The configured laptop IP is often stale (hotspots hand out a new one each
 * time), so probe the neighbours on our own subnet for a backend on port 3000. */
static bool discover_backend(void)
{
    uint32_t ip = ntohl(s_local_ip.addr);
    if (ip == 0) {
        return false;
    }
    uint32_t base = ip & 0xFFFFFF00u;
    uint32_t low = ip & 0xFF;
    /* Phone hotspots use x.x.x.1-14; scan around our own address first. */
    for (uint32_t off = 1; off <= 30; off++) {
        uint32_t host = (low & 0xF0u) + (off % 16);
        if (off > 16) host = low + (off - 16);
        if (host == low || host == 0 || host > 254) {
            continue;
        }
        uint32_t candidate = base | host;
        char url[96];
        snprintf(url, sizeof(url), "http://%lu.%lu.%lu.%lu:3000/api/level",
                 (unsigned long)(candidate >> 24) & 0xFF, (unsigned long)(candidate >> 16) & 0xFF,
                 (unsigned long)(candidate >> 8) & 0xFF, (unsigned long)candidate & 0xFF);
        if (backend_answers(url)) {
            strlcpy(s_server_url, url, sizeof(s_server_url));
            ESP_LOGI(TAG, "Backend found at %s", url);
            return true;
        }
    }
    return false;
}

static void wifi_apply(int index)
{
    wifi_config_t config = {0};
    strlcpy((char *)config.sta.ssid, s_networks[index].ssid, sizeof(config.sta.ssid));
    strlcpy((char *)config.sta.password, s_networks[index].pass, sizeof(config.sta.password));
    esp_wifi_set_config(WIFI_IF_STA, &config);
    s_net_index = index;
    use_configured_url();
    ESP_LOGI(TAG, "Connecting to Wi-Fi \"%s\"", s_networks[index].ssid);
}

/* Called by the network task when the backend is unreachable on this network. */
static void wifi_next_network(void)
{
    if (NETWORK_COUNT < 2) {
        return;
    }
    s_connect_failures = 0;
    esp_wifi_disconnect(); /* the disconnect handler reconnects with the new config */
    wifi_apply((s_net_index + 1) % NETWORK_COUNT);
}

static void wifi_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        LOCK();
        s_state.wifi_up = false;
        UNLOCK();
        if (++s_connect_failures >= 5 && NETWORK_COUNT > 1) {
            s_connect_failures = 0;
            wifi_apply((s_net_index + 1) % NETWORK_COUNT);
        }
        ESP_LOGW(TAG, "Wi-Fi disconnected, retrying");
        esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        s_connect_failures = 0;
        ip_event_got_ip_t *event = (ip_event_got_ip_t *)data;
        ESP_LOGI(TAG, "Wi-Fi up, IP " IPSTR, IP2STR(&event->ip_info.ip));
        s_local_ip = event->ip_info.ip;
        LOCK();
        s_state.wifi_up = true;
        UNLOCK();
    }
}

static void wifi_start(void)
{
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_sta();

    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&init));
    ESP_ERROR_CHECK(esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID, wifi_event, NULL));
    ESP_ERROR_CHECK(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_GOT_IP, wifi_event, NULL));

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    wifi_apply(0);
    ESP_ERROR_CHECK(esp_wifi_start());
}

/* ------------------------------------------------------------------ tiny JSON readers */
/* The backend reply is small and flat on purpose; these readers only need to find a key. */

static bool json_str(const char *json, const char *key, char *out, size_t out_len)
{
    char pattern[32];
    snprintf(pattern, sizeof(pattern), "\"%s\":\"", key);
    const char *p = strstr(json, pattern);
    if (!p || out_len == 0) {
        return false;
    }
    p += strlen(pattern);
    size_t n = 0;
    while (*p && *p != '"' && n + 1 < out_len) {
        if (*p == '\\' && p[1]) {
            p++;
        }
        out[n++] = *p++;
    }
    out[n] = '\0';
    return true;
}

static bool json_bool(const char *json, const char *key, bool *out)
{
    char pattern[32];
    snprintf(pattern, sizeof(pattern), "\"%s\":", key);
    const char *p = strstr(json, pattern);
    if (!p) {
        return false;
    }
    p += strlen(pattern);
    *out = strncmp(p, "true", 4) == 0;
    return true;
}

static bool json_num(const char *json, const char *key, float *out)
{
    char pattern[32];
    snprintf(pattern, sizeof(pattern), "\"%s\":", key);
    const char *p = strstr(json, pattern);
    if (!p) {
        return false;
    }
    p += strlen(pattern);
    if (strncmp(p, "null", 4) == 0) {
        return false;
    }
    *out = strtof(p, NULL);
    return true;
}

/* ------------------------------------------------------------------ network task */

typedef struct {
    char *buf;
    int len;
    int cap;
} http_body_t;

static esp_err_t http_event(esp_http_client_event_t *evt)
{
    http_body_t *body = (http_body_t *)evt->user_data;
    if (evt->event_id == HTTP_EVENT_ON_DATA && body) {
        int copy = evt->data_len;
        if (body->len + copy >= body->cap) {
            copy = body->cap - body->len - 1;
        }
        if (copy > 0) {
            memcpy(body->buf + body->len, evt->data, copy);
            body->len += copy;
            body->buf[body->len] = '\0';
        }
    }
    return ESP_OK;
}

/* Copies a backend reply (level, screen text, siren...) into the shared state. */
static void apply_reply(const char *reply)
{
    LOCK();
    s_state.online = true;
    json_str(reply, "level", s_state.level, sizeof(s_state.level));
    json_str(reply, "hazard", s_state.hazard, sizeof(s_state.hazard));
    json_str(reply, "lang", s_state.lang, sizeof(s_state.lang));
    json_bool(reply, "siren", &s_state.siren);
    json_bool(reply, "powerOut", &s_state.power_out);
    json_str(reply, "color", s_state.color, sizeof(s_state.color));
    json_str(reply, "title", s_state.title, sizeof(s_state.title));
    json_str(reply, "line", s_state.line, sizeof(s_state.line));
    if (!json_str(reply, "sub", s_state.sub, sizeof(s_state.sub))) {
        s_state.sub[0] = '\0';
    }
    s_state.have_water = json_num(reply, "waterCm", &s_state.water_cm);
    float seq = 0;
    if (json_num(reply, "speechSeq", &seq)) {
        s_state.speech_seq = (int)seq;
    }
    s_state.reply_seq++;
    UNLOCK();
}

/* ------------------------------------------------------------------ camera task */
/* Sends a JPEG of the gauge every few seconds; the backend reads the water line. */

static mosaico_camera_handle_t s_cam;
static jpeg_encoder_handle_t s_jpeg_enc;
static uint8_t *s_jpeg_buf;
static size_t s_jpeg_cap;

static bool camera_open(void)
{
    mosaico_camera_config_t config = MOSAICO_CAMERA_DEFAULT_CONFIG();
    config.pixel_format = V4L2_PIX_FMT_UYVY;
    esp_err_t ret = mosaico_camera_new(&config, &s_cam);
    if (ret == ESP_OK) ret = mosaico_camera_open(s_cam);
    if (ret == ESP_OK) ret = mosaico_camera_start_stream(s_cam);
    if (ret != ESP_OK) {
        if (s_cam && mosaico_camera_del(s_cam) == ESP_OK) s_cam = NULL;
        return false;
    }
    if (!s_jpeg_buf) {
        mosaico_camera_info_t info = {0};
        if (mosaico_camera_get_info(s_cam, &info) != ESP_OK) return false;
        const jpeg_encode_memory_alloc_cfg_t mem = {.buffer_direction = JPEG_ENC_ALLOC_OUTPUT_BUFFER};
        s_jpeg_buf = jpeg_alloc_encoder_mem(info.frame_buffer_size, &mem, &s_jpeg_cap);
        const jpeg_encode_engine_cfg_t eng = {.timeout_ms = 1000};
        if (!s_jpeg_buf || jpeg_new_encoder_engine(&eng, &s_jpeg_enc) != ESP_OK) return false;
    }
    return true;
}

static esp_err_t camera_capture_jpeg(size_t *out_size)
{
    mosaico_camera_frame_t frame = {0};
    ESP_RETURN_ON_ERROR(mosaico_camera_get_frame(s_cam, &frame), TAG, "get frame");
    esp_err_t err = ESP_ERR_NOT_SUPPORTED;
    uint32_t encoded = 0;
    if (frame.pixel_format == V4L2_PIX_FMT_UYVY && frame.size) {
        const jpeg_encode_cfg_t cfg = {
            .height = frame.height,
            .width = frame.width,
            .src_type = JPEG_ENCODE_IN_FORMAT_YUV422,
            .sub_sample = JPEG_DOWN_SAMPLING_YUV422,
            .image_quality = 70,
        };
        err = jpeg_encoder_process(s_jpeg_enc, &cfg, frame.data, frame.size, s_jpeg_buf, s_jpeg_cap, &encoded);
    }
    esp_err_t ret_err = mosaico_camera_return_frame(s_cam, &frame);
    ESP_RETURN_ON_ERROR(err, TAG, "JPEG encode");
    ESP_RETURN_ON_ERROR(ret_err, TAG, "return frame");
    *out_size = encoded;
    return ESP_OK;
}

static void camera_task(void *arg)
{
    static char reply[1024];
    uint32_t next_try = 0;
    while (true) {
        vTaskDelay(pdMS_TO_TICKS(AWAS_FRAME_PERIOD_MS));
        if (!s_cam) {
            if (now_ms() < next_try) continue;
            if (!camera_open()) {
                next_try = now_ms() + 3000;
                continue;
            }
            ESP_LOGI(TAG, "Camera ready");
            LOCK();
            s_state.cam_ok = true;
            UNLOCK();
        }
        LOCK();
        bool wifi_up = s_state.wifi_up;
        UNLOCK();
        if (!wifi_up) continue;

        size_t size = 0;
        if (camera_capture_jpeg(&size) != ESP_OK || size == 0) {
            ESP_LOGW(TAG, "Camera capture failed");
            continue;
        }
        char url[96];
        strlcpy(url, s_server_url, sizeof(url));
        char *tail = strstr(url, "/api/level");
        if (!tail) continue;
        strcpy(tail, "/api/frame");

        http_body_t body = {.buf = reply, .len = 0, .cap = sizeof(reply)};
        reply[0] = '\0';
        esp_http_client_config_t config = {
            .url = url,
            .method = HTTP_METHOD_POST,
            .timeout_ms = 5000,
            .event_handler = http_event,
            .user_data = &body,
            .buffer_size_tx = 2048,
        };
        esp_http_client_handle_t client = esp_http_client_init(&config);
        esp_http_client_set_header(client, "Content-Type", "image/jpeg");
        esp_http_client_set_post_field(client, (const char *)s_jpeg_buf, (int)size);
        esp_err_t err = esp_http_client_perform(client);
        int status = esp_http_client_get_status_code(client);
        esp_http_client_cleanup(client);
        if (err == ESP_OK && status == 200 && body.len > 0) {
            apply_reply(reply);
        } else {
            ESP_LOGW(TAG, "Frame POST failed (%s, HTTP %d)", esp_err_to_name(err), status);
        }
    }
}

static void net_task(void *arg)
{
    static char reply[1024];
    char payload[200];
    uint32_t last_post = 0;
    int failures = 0;

    while (true) {
        vTaskDelay(pdMS_TO_TICKS(100));

        LOCK();
        bool wifi_up = s_state.wifi_up;
        bool urgent = s_state.ev_help || s_state.ev_touch >= 0 || s_state.ev_motion;
        UNLOCK();
        if (!wifi_up || (!urgent && now_ms() - last_post < AWAS_POST_PERIOD_MS)) {
            continue;
        }
        last_post = now_ms();

        LOCK();
        int n = snprintf(payload, sizeof(payload), "{");
        if (s_state.tof_ok && s_state.distance_mm > 0) {
            n += snprintf(payload + n, sizeof(payload) - n, "\"distance_mm\":%d,", s_state.distance_mm);
        }
        if (s_state.interact_ok) {
            n += snprintf(payload + n, sizeof(payload) - n, "\"light\":%d,\"pir\":%s,", s_state.light,
                          s_state.ev_motion ? "true" : "false");
        }
        n += snprintf(payload + n, sizeof(payload) - n, "\"touch\":%d,\"button\":%s}", s_state.ev_touch,
                      s_state.ev_help ? "true" : "false");
        s_state.ev_motion = false;
        s_state.ev_help = false;
        s_state.ev_touch = -1;
        UNLOCK();

        http_body_t body = {.buf = reply, .len = 0, .cap = sizeof(reply)};
        reply[0] = '\0';
        esp_http_client_config_t config = {
            .url = s_server_url,
            .method = HTTP_METHOD_POST,
            .timeout_ms = 1500,
            .event_handler = http_event,
            .user_data = &body,
        };
        esp_http_client_handle_t client = esp_http_client_init(&config);
        esp_http_client_set_header(client, "Content-Type", "application/json");
        esp_http_client_set_post_field(client, payload, strlen(payload));
        esp_err_t err = esp_http_client_perform(client);
        int status = esp_http_client_get_status_code(client);
        esp_http_client_cleanup(client);

        if (err != ESP_OK || status != 200 || body.len == 0) {
            failures++;
            ESP_LOGW(TAG, "POST failed (%s, HTTP %d), %d in a row", esp_err_to_name(err), status, failures);
            if (failures >= 3) {
                LOCK();
                s_state.online = false;
                UNLOCK();
            }
            /* After a few misses, look for the backend on our subnet. */
            if (failures == 3 || failures == 6) {
                if (discover_backend()) {
                    failures = 0;
                    continue;
                }
            }
            /* Wi-Fi is up but the backend never answers (e.g. guest Wi-Fi blocks
             * device-to-device traffic): try the next network. */
            if (failures >= 10) {
                ESP_LOGW(TAG, "Backend unreachable on \"%s\", switching network", s_networks[s_net_index].ssid);
                failures = 0;
                wifi_next_network();
            }
            continue;
        }
        failures = 0;

        apply_reply(reply);
    }
}

/* ------------------------------------------------------------------ sensors + LEDs task */

static vl53l0x_handle_t s_tof;
static mosaico_module_lease_t s_tof_lease;

static bool slot_has_tof(mosaico_module_mgr_slot_t slot)
{
    mosaico_module_mgr_info_t info;
    if (mosaico_module_mgr_get_info(slot, &info) != ESP_OK) {
        return false;
    }
    return info.presence == MOSAICO_MODULE_PRESENCE_PRESENT &&
           info.descriptor_state == MOSAICO_MODULE_DESCRIPTOR_VALID &&
           info.eeprom.board_type == MOSAICO_BOARD_TYPE_TOF;
}

static bool slot_has_tof_any(void)
{
    return slot_has_tof(MOSAICO_MODULE_MGR_SLOT_LEFT) || slot_has_tof(MOSAICO_MODULE_MGR_SLOT_RIGHT);
}

static void tof_close(void)
{
    if (s_tof) {
        vl53l0x_destroy(s_tof);
        s_tof = NULL;
    }
    if (s_tof_lease.id) {
        mosaico_module_mgr_release(&s_tof_lease);
        s_tof_lease = (mosaico_module_lease_t){0};
    }
}

static bool tof_open(void)
{
    const mosaico_module_mgr_slot_t slots[] = {MOSAICO_MODULE_MGR_SLOT_LEFT, MOSAICO_MODULE_MGR_SLOT_RIGHT};
    for (int i = 0; i < 2; i++) {
        if (!slot_has_tof(slots[i])) {
            continue;
        }
        const mosaico_module_mgr_claim_config_t claim = {
            .expected_type = MOSAICO_BOARD_TYPE_TOF,
            .slot = slots[i],
            .timeout_ms = 0,
        };
        if (mosaico_module_mgr_claim(&claim, &s_tof_lease) != ESP_OK) {
            continue;
        }
        if (mosaico_tof_new((bsp_subboard_slot_t)slots[i], &s_tof) == ESP_OK) {
            ESP_LOGI(TAG, "ToF ready in %s slot", mosaico_module_mgr_slot_to_name(slots[i]));
            return true;
        }
        ESP_LOGW(TAG, "ToF init failed in %s slot", mosaico_module_mgr_slot_to_name(slots[i]));
        tof_close();
    }
    return false;
}

static void sensor_task(void *arg)
{
    esp_err_t ret = mosaico_module_mgr_init(NULL);
    if (ret != ESP_OK && ret != ESP_ERR_INVALID_STATE) {
        ESP_LOGE(TAG, "Module manager init failed: %s", esp_err_to_name(ret));
    }

    mosaico_interact_handle_t interact = NULL;
    mosaico_interact_config_t interact_cfg = MOSAICO_INTERACT_DEFAULT_CONFIG();
    mosaico_interact_inputs_t prev = {0};
    uint32_t next_tof_try = 0, next_interact_try = 0, tof_last_sample = 0;
    int median_buf[5] = {0};
    int median_n = 0;
    bool flash_on = false;
    uint32_t last_flash = 0;

    while (true) {
        uint32_t t = now_ms();

        /* --- ToF: water level --- */
        if (!s_tof && t >= next_tof_try) {
            if (tof_open()) {
                tof_last_sample = t;
            } else {
                next_tof_try = t + 1000;
            }
        }
        if (s_tof) {
            /* Blocking single measurement (about 30 ms) in this BSP version. */
            vl53l0x_data_t data = {0};
            ret = vl53l0x_single_measure(s_tof, &data);
            bool ready = ret == ESP_OK;
            if (ret != ESP_OK || !slot_has_tof_any()) {
                ESP_LOGW(TAG, "ToF lost, reconnecting");
                tof_close();
                LOCK();
                s_state.tof_ok = false;
                UNLOCK();
                next_tof_try = t + 1000;
            } else if (ready) {
                tof_last_sample = t;
                if (data.valid) {
                    /* Median of the last five readings smooths ripples. */
                    median_buf[median_n++ % 5] = data.distance_mm;
                    int count = median_n < 5 ? median_n : 5;
                    int sorted[5];
                    memcpy(sorted, median_buf, sizeof(sorted));
                    for (int a = 0; a < count; a++) {
                        for (int b = a + 1; b < count; b++) {
                            if (sorted[b] < sorted[a]) {
                                int tmp = sorted[a];
                                sorted[a] = sorted[b];
                                sorted[b] = tmp;
                            }
                        }
                    }
                    LOCK();
                    s_state.tof_ok = true;
                    s_state.distance_mm = sorted[count / 2];
                    UNLOCK();
                }
            }
        }

        /* --- Interaction board: light, PIR, touch pads, LEDs --- */
        if (!interact && t >= next_interact_try) {
            if (mosaico_interact_open(&interact_cfg, &interact) != ESP_OK) {
                if (interact) {
                    mosaico_interact_close(interact);
                }
                interact = NULL;
                next_interact_try = t + 1000;
            } else {
                ESP_LOGI(TAG, "Interaction board ready");
                memset(&prev, 0, sizeof(prev));
            }
        }
        if (interact) {
            mosaico_interact_inputs_t in;
            if (mosaico_interact_read_inputs(interact, &in) != ESP_OK) {
                ESP_LOGW(TAG, "Interaction board lost, reconnecting");
                mosaico_interact_close(interact);
                interact = NULL;
                LOCK();
                s_state.interact_ok = false;
                UNLOCK();
                next_interact_try = t + 1000;
            } else {
                LOCK();
                s_state.interact_ok = true;
                s_state.light = in.light_level;
                s_state.motion = in.motion_detected;
                if (in.motion_detected && !prev.motion_detected) {
                    s_state.ev_motion = true;
                }
                if (in.left_pressed && !prev.left_pressed) {
                    /* Left pad: next language. */
                    s_state.ev_touch = (lang_index(s_state.lang) + 1) % 4;
                    buzz(120);
                }
                if (in.right_pressed && !prev.right_pressed) {
                    /* Right pad: help, rings the village contact. */
                    s_state.ev_help = true;
                    buzz(120);
                }
                uint32_t color = parse_hex_color(s_state.color, 0x16a34a);
                bool flash = s_state.siren;
                UNLOCK();
                prev = in;

                if (t - last_flash >= 300) {
                    last_flash = t;
                    flash_on = flash ? !flash_on : true;
                    mosaico_interact_rgb_t rgb = {
                        .r = flash_on ? (color >> 16) & 0xFF : 0,
                        .g = flash_on ? (color >> 8) & 0xFF : 0,
                        .b = flash_on ? color & 0xFF : 0,
                    };
                    mosaico_interact_led_fill(interact, rgb);
                }
            }
        }

        vTaskDelay(pdMS_TO_TICKS(50));
    }
}

/* ------------------------------------------------------------------ audio (shared by siren and push-to-talk) */

static esp_codec_dev_handle_t s_mic;
static esp_codec_dev_handle_t s_speaker;
static char s_audio_status[24] = "audio init";

static void audio_init(void)
{
    esp_codec_dev_sample_info_t info = {.sample_rate = 16000, .bits_per_sample = 16, .channel = 1};
    s_mic = bsp_audio_codec_microphone_init();
    s_speaker = bsp_audio_codec_speaker_init();
    if (!s_mic || !s_speaker) {
        strlcpy(s_audio_status, "codec init fail", sizeof(s_audio_status));
        return;
    }
    int rm = esp_codec_dev_open(s_mic, &info);
    int rs = esp_codec_dev_open(s_speaker, &info);
    if (rm != ESP_CODEC_DEV_OK || rs != ESP_CODEC_DEV_OK) {
        snprintf(s_audio_status, sizeof(s_audio_status), "mic %d spk %d", rm, rs);
        if (rm != ESP_CODEC_DEV_OK) s_mic = NULL;
        if (rs != ESP_CODEC_DEV_OK) s_speaker = NULL;
        return;
    }
    esp_codec_dev_set_in_gain(s_mic, 30.0f);
    esp_codec_dev_set_out_vol(s_speaker, 80);
    strlcpy(s_audio_status, "mic+spk OK", sizeof(s_audio_status));
}

/* ------------------------------------------------------------------ siren task */

#define SIREN_RATE 16000

static void siren_task(void *arg)
{
    esp_codec_dev_handle_t speaker = s_speaker;
    if (!speaker) {
        ESP_LOGW(TAG, "Speaker unavailable, siren disabled");
        vTaskDelete(NULL);
        return;
    }
    const int samples = SIREN_RATE / 4; /* 250 ms per tone */
    int16_t *tone_hi = malloc(samples * sizeof(int16_t));
    int16_t *tone_lo = malloc(samples * sizeof(int16_t));
    int16_t *silence = calloc(samples, sizeof(int16_t));
    if (!tone_hi || !tone_lo || !silence) {
        ESP_LOGW(TAG, "No memory for siren tones");
        vTaskDelete(NULL);
        return;
    }
    for (int i = 0; i < samples; i++) {
        tone_hi[i] = (int16_t)(12000 * sinf(2 * M_PI * 1000 * i / SIREN_RATE));
        tone_lo[i] = (int16_t)(12000 * sinf(2 * M_PI * 700 * i / SIREN_RATE));
    }

    while (true) {
        LOCK();
        /* Siren also runs offline: the last known level stays in s_state. */
        bool on = s_state.siren;
        bool speak = !on && s_state.wifi_up && s_state.speech_seq > s_state.speech_played;
        int seq = s_state.speech_seq;
        UNLOCK();
        if (speak) {
            /* Stream the latest clip (16 kHz mono PCM) straight into the codec. */
            LOCK();
            s_state.speech_played = seq;
            UNLOCK();
            char url[96];
            strlcpy(url, s_server_url, sizeof(url));
            char *tail = strstr(url, "/api/level");
            if (tail) {
                strcpy(tail, "/api/speech");
                esp_http_client_config_t cfg = {.url = url, .method = HTTP_METHOD_GET, .timeout_ms = 5000};
                esp_http_client_handle_t client = esp_http_client_init(&cfg);
                if (client && esp_http_client_open(client, 0) == ESP_OK) {
                    esp_http_client_fetch_headers(client);
                    static uint8_t chunk[4096];
                    int n;
                    while ((n = esp_http_client_read(client, (char *)chunk, sizeof(chunk))) > 0) {
                        esp_codec_dev_write(speaker, chunk, n);
                    }
                    esp_http_client_close(client);
                }
                if (client) esp_http_client_cleanup(client);
            }
            continue;
        }
        if (on) {
            esp_codec_dev_write(speaker, tone_hi, samples * sizeof(int16_t));
            esp_codec_dev_write(speaker, tone_lo, samples * sizeof(int16_t));
        } else {
            /* Writing silence keeps the output clean; an idle DMA buffer replays noise. */
            esp_codec_dev_write(speaker, silence, samples * sizeof(int16_t));
        }
    }
}

/* ------------------------------------------------------------------ push-to-talk task */
/* Records 5 s from the on-board mic and sends it to the backend, which
 * transcribes it, asks the agent, and sends the spoken answer back. */

#define TALK_RATE 16000
#define TALK_SECONDS 5

static void listen_task(void *arg)
{
    esp_codec_dev_handle_t mic = s_mic;
    if (!mic) {
        ESP_LOGW(TAG, "Microphone unavailable, push-to-talk disabled");
        vTaskDelete(NULL);
        return;
    }
    const size_t bytes = TALK_RATE * TALK_SECONDS * sizeof(int16_t);
    uint8_t *buf = heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!buf) buf = malloc(bytes);
    if (!buf) {
        ESP_LOGW(TAG, "No memory for push-to-talk buffer");
        vTaskDelete(NULL);
        return;
    }
    while (true) {
        vTaskDelay(pdMS_TO_TICKS(100));
        LOCK();
        bool go = s_state.ev_talk && s_state.wifi_up;
        s_state.ev_talk = false;
        if (go) s_state.listening = true;
        UNLOCK();
        if (!go) continue;
        buzz(80);
        /* Capture in 100 ms chunks. */
        size_t got = 0;
        const size_t chunk = TALK_RATE / 10 * sizeof(int16_t);
        while (got < bytes) {
            size_t n = bytes - got < chunk ? bytes - got : chunk;
            if (esp_codec_dev_read(mic, buf + got, n) != ESP_CODEC_DEV_OK) break;
            got += n;
        }
        LOCK();
        s_state.listening = false;
        UNLOCK();
        buzz(80);
        char url[96];
        strlcpy(url, s_server_url, sizeof(url));
        char *tail = strstr(url, "/api/level");
        if (!tail || got == 0) continue;
        strcpy(tail, "/api/listen");
        esp_http_client_config_t cfg = {.url = url, .method = HTTP_METHOD_POST, .timeout_ms = 15000, .buffer_size_tx = 4096};
        esp_http_client_handle_t client = esp_http_client_init(&cfg);
        if (!client) continue;
        esp_http_client_set_header(client, "Content-Type", "application/octet-stream");
        esp_http_client_set_post_field(client, (const char *)buf, (int)got);
        esp_err_t err = esp_http_client_perform(client);
        ESP_LOGI(TAG, "listen POST %s HTTP %d", esp_err_to_name(err), esp_http_client_get_status_code(client));
        esp_http_client_cleanup(client);
    }
}

/* ------------------------------------------------------------------ display */

static lv_obj_t *s_status, *s_title, *s_line, *s_sub, *s_water, *s_buttons[6];

static void lang_clicked(lv_event_t *e)
{
    int idx = (int)(intptr_t)lv_event_get_user_data(e);
    LOCK();
    if (idx == 4) {
        s_state.ev_help = true;
    } else if (idx == 5) {
        s_state.ev_talk = true;
    } else {
        s_state.ev_touch = idx;
    }
    UNLOCK();
    buzz(120);
}

static lv_obj_t *make_label(lv_obj_t *parent, const lv_font_t *font, lv_align_t align, int x, int y)
{
    lv_obj_t *label = lv_label_create(parent);
    lv_obj_set_style_text_font(label, font, 0);
    lv_obj_set_style_text_color(label, lv_color_white(), 0);
    lv_obj_align(label, align, x, y);
    return label;
}

static void create_ui(void)
{
    lv_obj_t *screen = lv_screen_active();
    lv_obj_remove_flag(screen, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_style_bg_color(screen, lv_color_hex(0x16a34a), 0);

    s_status = make_label(screen, &lv_font_montserrat_14, LV_ALIGN_TOP_MID, 0, 34);
    lv_label_set_text(s_status, "AWAS  |  starting");

    s_title = make_label(screen, &lv_font_montserrat_48, LV_ALIGN_TOP_MID, 0, 84);
    lv_label_set_text(s_title, "AWAS");

    s_water = make_label(screen, &lv_font_montserrat_20, LV_ALIGN_TOP_MID, 0, 146);
    lv_label_set_text(s_water, "");

    s_line = make_label(screen, &lv_font_montserrat_28, LV_ALIGN_TOP_MID, 0, 186);
    lv_obj_set_width(s_line, 400);
    lv_label_set_long_mode(s_line, LV_LABEL_LONG_WRAP);
    lv_obj_set_style_text_align(s_line, LV_TEXT_ALIGN_CENTER, 0);
    lv_label_set_text(s_line, "Connecting...");

    s_sub = make_label(screen, &lv_font_montserrat_20, LV_ALIGN_TOP_MID, 0, 300);
    lv_obj_set_width(s_sub, 400);
    lv_obj_set_style_text_align(s_sub, LV_TEXT_ALIGN_CENTER, 0);
    lv_label_set_text(s_sub, "");

    /* Language buttons + HELP. Montserrat has no CJK or Tamil glyphs, so ASCII labels. */
    static const char *labels[6] = {"BM", "CN", "TA", "EN", "HELP", "TALK"};
    for (int i = 0; i < 6; i++) {
        lv_obj_t *btn = lv_button_create(screen);
        if (i == 5) {
            /* Big push-to-talk button above the language row. */
            lv_obj_set_size(btn, 200, 64);
            lv_obj_align(btn, LV_ALIGN_BOTTOM_MID, 0, -104);
        } else {
            lv_obj_set_size(btn, i == 4 ? 92 : 64, 52);
            lv_obj_align(btn, LV_ALIGN_BOTTOM_MID, -150 + i * 72 + (i == 4 ? 14 : 0), -40);
        }
        lv_obj_set_style_radius(btn, 16, 0);
        lv_obj_set_style_bg_color(btn, lv_color_hex(i == 4 ? 0x7f1d1d : i == 5 ? 0x1e3a8a : 0x000000), 0);
        lv_obj_set_style_bg_opa(btn, LV_OPA_50, 0);
        lv_obj_add_event_cb(btn, lang_clicked, LV_EVENT_CLICKED, (void *)(intptr_t)i);
        lv_obj_t *label = lv_label_create(btn);
        lv_label_set_text(label, i == 5 ? LV_SYMBOL_AUDIO "  TALK" : labels[i]);
        lv_obj_set_style_text_font(label, &lv_font_montserrat_20, 0);
        lv_obj_center(label);
        s_buttons[i] = btn;
    }
}

static void update_ui(void)
{
    awas_state_t s;
    LOCK();
    s = s_state;
    UNLOCK();

    uint32_t color = parse_hex_color(s.color, 0x16a34a);
    lv_obj_t *screen = lv_screen_active();
    if (s.power_out) {
        /* Night mode: black screen, level colour on the text, saves battery. */
        lv_obj_set_style_bg_color(screen, lv_color_black(), 0);
        lv_obj_set_style_text_color(s_title, lv_color_hex(color), 0);
    } else {
        lv_obj_set_style_bg_color(screen, lv_color_hex(color), 0);
        lv_obj_set_style_text_color(s_title, lv_color_white(), 0);
    }

    lv_label_set_text(s_title, s.title);
    lv_label_set_text(s_line, s.line);
    lv_label_set_text(s_sub, s.sub);
    if (s.have_water) {
        lv_label_set_text_fmt(s_water, "Water %.1f cm", (double)s.water_cm);
    } else if (s.tof_ok) {
        lv_label_set_text_fmt(s_water, "Sensor %d mm", s.distance_mm);
    } else {
        lv_label_set_text(s_water, "");
    }
    if (s.listening) {
        lv_label_set_text(s_status, "AWAS  |  LISTENING...  speak now");
    } else
    lv_label_set_text_fmt(s_status, "AWAS | %s %s | %s%s | %s%s", s_networks[s_net_index].ssid,
                          !s.wifi_up ? "NO WIFI" : s.online ? "ONLINE" : "OFFLINE",
                          s.tof_ok ? "ToF OK" : s.cam_ok ? "CAM OK" : "no sensor",
                          s.interact_ok ? " | sensors OK" : "",
                          s_audio_status,
                          s.power_out ? " | ON BATTERY" : "");

    int active = lang_index(s.lang);
    for (int i = 0; i < 4; i++) {
        lv_obj_set_style_bg_opa(s_buttons[i], i == active ? LV_OPA_COVER : LV_OPA_50, 0);
    }
}

static void ai_button_cb(void *handle, void *data)
{
    (void)handle;
    (void)data;
    LOCK();
    s_state.ev_talk = true;
    UNLOCK();
}

/* ------------------------------------------------------------------ main */

void app_main(void)
{
    /* First thing: hold the board's power rail. Without this the board can
     * switch itself off once the POWER button is released. */
    esp_err_t pret = bsp_power_init();
    if (pret != ESP_OK) {
        ESP_LOGE(TAG, "Power init failed: %s", esp_err_to_name(pret));
    }
    s_lock = xSemaphoreCreateMutex();

    bsp_display_config_t display_config = BSP_DISPLAY_DEFAULT_CONFIG();
    display_config.enable_touch = true;
    /* Rotate in the panel driver (BSP), so touch follows the picture. */
    display_config.rotation = AWAS_SCREEN_ROTATION;
    lv_display_t *display = bsp_display_start_with_config(&display_config);
    if (!display) {
        ESP_LOGE(TAG, "Display initialization failed");
    } else if (bsp_display_lock(-1)) {
        create_ui();
        bsp_display_unlock();
    }

    if (bsp_motor_init() != ESP_OK) {
        ESP_LOGW(TAG, "Vibration motor unavailable");
    }

    wifi_start();
    audio_init();
    xTaskCreate(sensor_task, "awas_sensors", 6144, NULL, 5, NULL);
    xTaskCreate(net_task, "awas_net", 8192, NULL, 5, NULL);
    xTaskCreate(siren_task, "awas_siren", 4096, NULL, 4, NULL);
    xTaskCreate(camera_task, "awas_camera", 8192, NULL, 4, NULL);
    xTaskCreate(listen_task, "awas_listen", 6144, NULL, 4, NULL);
    /* Orange AI button on top of the device = push-to-talk. */
    static button_handle_t buttons[BSP_BUTTON_NUM];
    int count = 0;
    if (bsp_iot_button_create(buttons, &count, BSP_BUTTON_NUM) == ESP_OK && count > 0) {
        iot_button_register_cb(buttons[BSP_BUTTON_AI], BUTTON_SINGLE_CLICK, NULL, ai_button_cb, NULL);
    }

    char last_level[12] = "";
    while (true) {
        if (display && bsp_display_lock(-1)) {
            update_ui();
            bsp_display_unlock();
        }
        /* Long buzz when the level changes. */
        LOCK();
        bool changed = strcmp(last_level, s_state.level) != 0;
        strlcpy(last_level, s_state.level, sizeof(last_level));
        bool evac = strcmp(s_state.level, "EVACUATE") == 0;
        UNLOCK();
        if (changed && evac) {
            buzz(600);
        }
        if (s_buzz_until && (int32_t)(now_ms() - s_buzz_until) >= 0) {
            s_buzz_until = 0;
            bsp_motor_set(false);
        }
        vTaskDelay(pdMS_TO_TICKS(50));
    }
}
